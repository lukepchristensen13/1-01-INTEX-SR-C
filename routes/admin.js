// Admin site for SRCA staff. Roles:
//   admin  – everything, including users and CSV export
//   editor – review entries, manage inquiries and projects
//   viewer – read only
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db/knex');
const { requireRole } = require('../lib/auth');
const { getResults } = require('../lib/results');
const totp = require('../lib/totp');
const money = require('../lib/money');
const triage = require('../lib/triage');
const OPTIONS = require('../lib/inquiry-options');
const versions = require('../lib/content-versions');
const mailer = require('../lib/mailer');
const QRCode = require('qrcode');

const router = express.Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const STAFF = requireRole('admin', 'editor', 'viewer');
const EDIT = requireRole('admin', 'editor');
const ADMIN = requireRole('admin');

const STATUSES = { new: 'New', contacted: 'Contacted', in_conversation: 'In conversation', partner: 'Partner/Donor', closed: 'Closed' };
const TYPES = ['donor', 'funder', 'university', 'business', 'volunteer', 'other'];

router.use(STAFF);
router.use((req, res, next) => {
  res.locals.statuses = STATUSES;
  res.locals.canEdit = ['admin', 'editor'].includes(req.session.user.role);
  res.locals.isAdmin = req.session.user.role === 'admin';
  res.locals.mfaOn = Boolean(req.session.user.mfa);
  // Set REQUIRE_MFA=true in .env to make every staff member turn on MFA before using the admin site
  if (process.env.REQUIRE_MFA === 'true' && !req.session.user.mfa && req.path !== '/mfa') {
    return res.redirect('/admin/mfa');
  }
  next();
});

function flash(req, msg) { req.session.flash = msg; }

// Weekdays (Mon–Fri) since a date, worked out in SQL. "Overdue" = still New after 5 business days.
const businessDaysSince = (col) => `(SELECT count(*) FROM generate_series((${col})::date + 1, current_date, interval '1 day') d WHERE extract(isodow FROM d) < 6)`;

// The triage tables arrive with migration 006. Until it has run, the CRM works as before.
let triageReady = false;
async function triageTables() {
  if (!triageReady) triageReady = await db.schema.hasTable('triage_reviews');
  return triageReady;
}

// ---------- MFA setup (authenticator app) ----------
async function renderMfaSetup(req, res, user, error = null) {
  const secret = req.session.mfaSetup || (req.session.mfaSetup = totp.newSecret());
  const url = totp.otpauthUrl(secret, user.email);
  // Build the QR locally so the shared MFA secret is not sent to an outside QR service.
  const qrDataUrl = await QRCode.toDataURL(url, { errorCorrectionLevel: 'M', margin: 2, width: 240 });
  return res.status(error ? 400 : 200).render('admin/mfa', {
    title: 'Two-step login', enabled: false, secret, url, qrDataUrl, error,
  });
}

router.get('/mfa', wrap(async (req, res) => {
  const user = await db('users').where('user_id', req.session.user.id).first();
  if (user.mfa_enabled) return res.render('admin/mfa', { title: 'Two-step login', enabled: true, secret: null, url: null, error: null });
  return renderMfaSetup(req, res, user);
}));

router.post('/mfa', wrap(async (req, res) => {
  const user = await db('users').where('user_id', req.session.user.id).first();
  const secret = req.session.mfaSetup;
  if (!secret || !totp.verify(secret, req.body.code)) {
    return renderMfaSetup(req, res, user, "That code didn't match. Type the newest code from the app.");
  }
  await db('users').where('user_id', user.user_id).update({ mfa_secret: secret, mfa_enabled: true });
  delete req.session.mfaSetup;
  req.session.user.mfa = true;
  flash(req, 'Two-step login is on. You will be asked for a code each time you log in.');
  res.redirect('/admin');
}));

// ---------- Dashboard (logged-in metric for IS 403) ----------
// Put review backlog, active inquiries, and aging new inquiries on the first
// staff screen so a small team can spot field reports and donor/partner requests
// that need attention without manually checking several lists.
router.get('/', wrap(async (req, res) => {
  const [[{ pending }], [{ openInq }], [{ overdue }], results, recentEntries] = await Promise.all([
    db('field_entries').where('review_status', 'pending').count({ pending: '*' }),
    db('inquiries').whereNot('status', 'closed').count({ openInq: '*' }),
    // Inquiries still marked New after 5 business days
    db('inquiries').where('status', 'new').whereRaw(`${businessDaysSince('created_at')} >= 5`).count({ overdue: '*' }),
    getResults(),
    db('field_entries as e').join('projects as p', 'p.project_id', 'e.project_id').join('users as u', 'u.user_id', 'e.recorded_by')
      .select('e.entry_id', 'e.entry_type', 'e.entry_date', 'e.review_status', 'p.name as project', 'u.full_name as recorder')
      .orderBy('e.created_at', 'desc').limit(6),
  ]);
  res.render('admin/dashboard', { title: 'Dashboard', pending: Number(pending), openInq: Number(openInq), overdue: Number(overdue), results, recentEntries });
}));

// ---------- Field entry review ----------
router.get('/entries', wrap(async (req, res) => {
  const status = ['pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : 'pending';
  const entries = await db('field_entries as e')
    .join('projects as p', 'p.project_id', 'e.project_id')
    .join('users as u', 'u.user_id', 'e.recorded_by')
    .leftJoin('entry_photos as ph', 'ph.entry_id', 'e.entry_id')
    .where('e.review_status', status)
    .groupBy('e.entry_id', 'p.name', 'u.full_name')
    .select('e.entry_id', 'e.entry_type', 'e.entry_date', 'e.people_served', 'e.employees', 'p.name as project', 'u.full_name as recorder')
    .count({ photos: 'ph.photo_id' })
    .orderBy('e.entry_date', 'desc');
  // Reviewer checks for each listed entry (advice only)
  const checks = await require('../lib/review-checks').checksFor(db, entries.map((e) => e.entry_id)).catch(() => new Map());
  res.render('admin/entries', { title: 'Field entries', entries, status, checks });
}));

router.get('/entries/:id', wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10) || 0;
  const entry = await db('field_entries as e')
    .join('projects as p', 'p.project_id', 'e.project_id')
    .join('users as u', 'u.user_id', 'e.recorded_by')
    .where('e.entry_id', id)
    .leftJoin('users as ub', 'ub.user_id', 'e.updated_by')
    .select('e.*', 'p.name as project', 'p.village', 'p.province', 'u.full_name as recorder', 'ub.full_name as updater')
    .first();
  if (!entry) return res.status(404).render('error', { title: 'Not found', message: 'That entry does not exist.' });
  const [photos, consents, audio] = await Promise.all([
    db('entry_photos as ph').leftJoin('users as rb', 'rb.user_id', 'ph.ai_reviewed_by').where('ph.entry_id', id).orderBy('ph.photo_id')
      .select('ph.photo_id', 'ph.is_public', 'ph.ai_person_flag', 'ph.ai_reviewed_at', 'ph.person_score', 'ph.check_status', 'rb.full_name as ai_reviewer')
      .catch(() => db('entry_photos').where('entry_id', id).orderBy('photo_id').select('photo_id', 'is_public')),
    db('consents').where('entry_id', id).orderBy('consent_id'),
    // Voice notes and spoken consent (empty until npm run db:migrate adds the table)
    db('entry_audio as a').leftJoin('users as eb', 'eb.user_id', 'a.transcript_edited_by').where('a.entry_id', id)
      .select('a.audio_id', 'a.kind', 'a.person_name', 'a.seconds', 'a.transcript', 'a.transcript_status', 'a.transcript_error', 'eb.full_name as transcript_editor')
      .orderBy('a.audio_id')
      // before npm run db:migrate adds the transcript columns
      .catch(() => db('entry_audio').where('entry_id', id).select('audio_id', 'kind', 'person_name', 'seconds').orderBy('audio_id').catch(() => [])),
  ]);
  const checks = (await require('../lib/review-checks').checksFor(db, [id]).catch(() => new Map())).get(id) || [];
  res.render('admin/entry', { title: `Entry #${id}`, entry, photos, consents, audio, money, checks, transcripts: require('../lib/transcribe').status(), photoCheck: require('../lib/photo-check').status() });
}));

// Photo privacy check: the reviewer decides about a photo where the AI saw a person the officer didn't mention
router.post('/photos/:id/privacy', EDIT, wrap(async (req, res) => {
  const photo = await db('entry_photos').where('photo_id', parseInt(req.params.id, 10) || 0).first('photo_id', 'entry_id');
  if (!photo) return res.status(404).send('Not found');
  let isPublic = false;
  if (req.body.decision === 'allow') {
    // Allowed only if everyone who gave consent for this report still agrees (same rule as when it arrived)
    const consents = await db('consents').where('entry_id', photo.entry_id);
    isPublic = consents.every((c) => c.consent_given && !c.withdrawn_at);
  }
  await db('entry_photos').where('photo_id', photo.photo_id).update({ is_public: isPublic, ai_reviewed_by: req.session.user.id, ai_reviewed_at: db.fn.now() });
  flash(req, isPublic ? 'Photo can be shown on the website once the entry is approved.' : 'Photo kept private.');
  res.redirect(`/admin/entries/${photo.entry_id}`);
}));

// The "Stay logged in" button in the log-out warning: any request keeps the session alive
router.get('/ping', (req, res) => res.status(204).end());

// Staff correct an AI transcript (the corrected text replaces the draft; who corrected it is shown)
router.post('/audio/:id/edit', EDIT, wrap(async (req, res) => {
  const clip = await db('entry_audio').where('audio_id', parseInt(req.params.id, 10) || 0).first('audio_id', 'entry_id');
  if (!clip) return res.status(404).send('Not found');
  await db('entry_audio').where('audio_id', clip.audio_id).update({
    transcript: String(req.body.transcript || '').trim().slice(0, 5000) || null,
    transcript_status: 'done', transcript_error: null, transcript_edited_by: req.session.user.id,
  });
  flash(req, 'Transcript saved.');
  res.redirect(`/admin/entries/${clip.entry_id}`);
}));

// Ask the server to write the AI transcript again (after a failure, or to replace a staff edit)
router.post('/audio/:id/transcribe', EDIT, wrap(async (req, res) => {
  const clip = await db('entry_audio').where('audio_id', parseInt(req.params.id, 10) || 0).first('audio_id', 'entry_id');
  if (!clip) return res.status(404).send('Not found');
  await db('entry_audio').where('audio_id', clip.audio_id).update({ transcript_status: 'pending', transcript_attempts: 0, transcript_error: null });
  require('../lib/transcribe').kick();
  flash(req, 'The transcript will be ready in a minute or two. Refresh the page to see it.');
  res.redirect(`/admin/entries/${clip.entry_id}`);
}));

// Play a voice clip. Staff only (this whole router needs a staff login); never public or cached.
router.get('/audio/:id', wrap(async (req, res) => {
  const clip = await db('entry_audio').where('audio_id', parseInt(req.params.id, 10) || 0).first();
  if (!clip) return res.status(404).send('Not found');
  res.set('Content-Type', clip.mime_type);
  res.set('Cache-Control', 'private, no-store');
  res.send(clip.data);
}));

router.post('/entries/:id/review', EDIT, wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10) || 0;
  const decision = req.body.decision === 'approved' ? 'approved' : 'rejected';
  await db('field_entries').where('entry_id', id).update({
    review_status: decision,
    review_comment: (req.body.comment || '').slice(0, 300) || null,
    reviewed_by: req.session.user.id,
    reviewed_at: db.fn.now(),
    updated_at: db.fn.now(),
  });
  flash(req, `Entry #${id} ${decision}.`);
  res.redirect('/admin/entries');
}));

// Office corrects an entry's numbers or note. The version goes up by 1, so if the
// field officer is fixing the same entry on their phone, the phone will show
// both versions and let them pick one.
router.post('/entries/:id/edit', EDIT, wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10) || 0;
  const entry = await db('field_entries').where('entry_id', id).first();
  if (!entry) return res.redirect('/admin/entries');
  const int = (v) => (v === undefined || v === '' ? null : Math.max(0, parseInt(v, 10) || 0));
  const num = (v) => (v === undefined || v === '' ? null : Math.max(0, Number(v) || 0));
  const date = /^\d{4}-\d{2}-\d{2}$/.test(req.body.entry_date || '') ? req.body.entry_date : entry.entry_date;
  await db('field_entries').where('entry_id', id).update({
    entry_date: date,
    people_served: int(req.body.people_served),
    employees: int(req.body.employees),
    hours_worked: int(req.body.hours_worked),
    monthly_revenue: num(req.body.monthly_revenue),
    note: String(req.body.note || '').slice(0, 2000) || null,
    version: entry.version + 1,
    updated_by: req.session.user.id,
    updated_at: db.fn.now(),
  });
  flash(req, `Entry #${id} corrected (version ${entry.version + 1}).`);
  res.redirect(`/admin/entries/${id}`);
}));

// Withdraw consent: the person's photos come off the public site right away
router.post('/consents/:id/withdraw', EDIT, wrap(async (req, res) => {
  const consent = await db('consents').where('consent_id', parseInt(req.params.id, 10) || 0).first();
  if (!consent) return res.redirect('/admin/entries');
  await db.transaction(async (trx) => {
    await trx('consents').where('consent_id', consent.consent_id).update({ withdrawn_at: trx.fn.now(), consent_given: false });
    await trx('entry_photos').where('entry_id', consent.entry_id).update({ is_public: false });
  });
  flash(req, 'Consent withdrawn. Photos from this entry are no longer public.');
  res.redirect(`/admin/entries/${consent.entry_id}`);
}));

// ---------- Inquiries (lite CRM) ----------
function inquiryQuery(q, withTriage) {
  const query = db('inquiries as i').leftJoin('users as u', 'u.user_id', 'i.owner_user_id')
    .select('i.*', 'u.full_name as owner_name')
    .select(db.raw(`(i.status = 'new' AND ${businessDaysSince('i.created_at')} >= 5) AS overdue`))
    .select(db.raw("(SELECT string_agg(p.name, ', ' ORDER BY p.pillar_id) FROM inquiry_pillars ip JOIN pillars p ON p.pillar_id = ip.pillar_id WHERE ip.inquiry_id = i.inquiry_id) AS pillar_names"))
    .orderBy('i.created_at', 'desc');
  if (withTriage) {
    // AI flags for the list. A staff decision (triage_reviews) wins over the AI suggestion.
    const latest = (field) => `(SELECT r.chosen FROM triage_reviews r WHERE r.inquiry_id = i.inquiry_id AND r.field = '${field}' ORDER BY r.review_id DESC LIMIT 1)`;
    query.leftJoin('inquiry_triage as t', 't.inquiry_id', 'i.inquiry_id')
      .select('t.suggested_type', db.raw(`COALESCE(${latest('value')}, t.likely_value) AS value_flag`),
        db.raw(`COALESCE(${latest('spam')} = 'spam', t.is_spam) AS spam_flag`));
    if (q.flag === 'spam') query.whereRaw(`COALESCE(${latest('spam')} = 'spam', t.is_spam) = TRUE`);
    if (q.flag === 'high') query.whereRaw(`COALESCE(${latest('value')}, t.likely_value) = 'high'`);
    if (q.flag === 'type') query.whereRaw("t.suggested_type IS NOT NULL AND t.suggested_type <> i.inquiry_type");
    if (q.flag === 'untriaged') query.whereNull('t.inquiry_id');
  }
  if (TYPES.includes(q.type)) query.where('i.inquiry_type', q.type);
  if (STATUSES[q.status]) query.where('i.status', q.status);
  if (q.owner) query.where('i.owner_user_id', parseInt(q.owner, 10) || 0);
  if (q.pillar) query.whereExists(db('inquiry_pillars as ip').whereRaw('ip.inquiry_id = i.inquiry_id').where('ip.pillar_id', parseInt(q.pillar, 10) || 0));
  const term = String(q.q || '').trim().slice(0, 100);
  if (term) {
    const pattern = '%' + term + '%';
    query.where((builder) => builder
      .whereRaw('i.full_name ILIKE ?', [pattern])
      .orWhereRaw('i.email ILIKE ?', [pattern])
      .orWhereRaw('i.organization ILIKE ?', [pattern]));
  }
  return query;
}

// Everything the CRM shows about one inquiry beyond the main row: AI triage, support types, extra contacts
async function inquiryExtras(id, withTriage) {
  const out = { triage: null, support: [], contacts: [], emails: [] };
  out.emails = await db('email_outbox').where('inquiry_id', id).orderBy('email_id').catch(() => []);
  if (!withTriage) return out;
  const [t, tPillars, decisions, support, contacts] = await Promise.all([
    db('inquiry_triage as t').leftJoin('users as u', 'u.user_id', 't.suggested_owner_id').where('t.inquiry_id', id).select('t.*', 'u.full_name as owner_name').first(),
    db('inquiry_triage_pillars as tp').join('pillars as p', 'p.pillar_id', 'tp.pillar_id').where('tp.inquiry_id', id).orderBy('p.pillar_id').select('p.pillar_id', 'p.name'),
    db('triage_reviews').where('inquiry_id', id).distinctOn('field').orderBy([{ column: 'field' }, { column: 'review_id', order: 'desc' }]).select('field', 'chosen', 'agreed'),
    db('inquiry_support_types').where('inquiry_id', id).pluck('support_type'),
    db('inquiry_contacts').where('inquiry_id', id).orderBy('contact_id'),
  ]);
  if (t) out.triage = { ...t, pillars: tPillars, decisions: Object.fromEntries(decisions.map((d) => [d.field, d])) };
  out.support = support;
  out.contacts = contacts;
  return out;
}

router.get('/inquiries', wrap(async (req, res) => {
  const q = { ...req.query, q: String(req.query.q || '').trim().slice(0, 100) };
  const withTriage = await triageTables();
  const [inquiries, staff, pillars, metrics, triageAccuracy] = await Promise.all([
    inquiryQuery(q, withTriage),
    db('users').whereIn('role', ['admin', 'editor']).where('is_active', true).select('user_id', 'full_name'),
    db('pillars').orderBy('pillar_id'),
    db('inquiries').select(db.raw(`COUNT(*) FILTER (WHERE status <> 'closed') AS open_count, COUNT(*) FILTER (WHERE status = 'new' AND ${businessDaysSince('created_at')} >= 5) AS overdue_count, COUNT(*) FILTER (WHERE status = 'in_conversation') AS conversation_count, COUNT(*) FILTER (WHERE status = 'partner') AS relationship_count`)).first(),
    withTriage ? triage.accuracy(db) : null,
  ]);

  const requestedId = parseInt(req.query.selected, 10) || null;
  const selectedInquiry = inquiries.find((row) => String(row.inquiry_id) === String(requestedId)) || null;
  let selectedNotes = [];
  let selectedPillars = [];
  let others = [];
  let extras = { triage: null, support: [], contacts: [], emails: [] };
  if (selectedInquiry) {
    extras = await inquiryExtras(selectedInquiry.inquiry_id, withTriage);
    [selectedNotes, selectedPillars, others] = await Promise.all([
      db('inquiry_notes as n').join('users as u', 'u.user_id', 'n.user_id')
        .where('n.inquiry_id', selectedInquiry.inquiry_id)
        .select('n.*', 'u.full_name').orderBy('n.created_at'),
      db('inquiry_pillars as ip').join('pillars as p', 'p.pillar_id', 'ip.pillar_id')
        .where('ip.inquiry_id', selectedInquiry.inquiry_id).pluck('p.name'),
      db('inquiries').whereRaw('lower(email) = lower(?)', [selectedInquiry.email])
        .whereNot('inquiry_id', selectedInquiry.inquiry_id)
        .select('inquiry_id', 'created_at', 'status'),
    ]);
  }
  res.render('admin/inquiries', {
    title: 'Inquiries', inquiries, staff, pillars, types: TYPES, q, metrics,
    selectedInquiry, selectedNotes, selectedPillars, others,
    triage: extras.triage, support: extras.support, contacts: extras.contacts, emails: extras.emails, triageAccuracy, options: OPTIONS,
    emailStatus: mailer.status(),
    triageStatus: triage.status(),
  });
}));

router.post('/inquiries', EDIT, wrap(async (req, res) => {
  const fullName = String(req.body.full_name || '').trim().slice(0, 120);
  const email = String(req.body.email || '').trim().toLowerCase().slice(0, 160);
  const type = TYPES.includes(req.body.inquiry_type) ? req.body.inquiry_type : '';
  const country = String(req.body.country || '').trim().slice(0, 80);
  const message = String(req.body.message || '').trim();
  const consent = req.body.consent_to_contact === 'true';
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  if (!fullName || !validEmail || !type || !country || !message || !consent) {
    flash(req, 'Enter a valid email, complete the required fields, and confirm the contact agreed to be contacted.');
    return res.redirect('/admin/inquiries?new=1');
  }

  const requestedOwner = parseInt(req.body.owner_user_id, 10) || null;
  const requestedPillar = parseInt(req.body.pillar_id, 10) || null;
  const activeOwner = requestedOwner
    ? await db('users').where('user_id', requestedOwner).whereIn('role', ['admin', 'editor']).where('is_active', true).first()
    : null;
  if (requestedOwner && !activeOwner) {
    flash(req, 'Choose an active admin or editor as the record owner.');
    return res.redirect('/admin/inquiries?new=1');
  }
  const status = ['new', 'contacted', 'in_conversation'].includes(req.body.status) ? req.body.status : 'new';
  const inquiryId = await db.transaction(async (trx) => {
    const [created] = await trx('inquiries').insert({
      inquiry_type: type,
      full_name: fullName,
      email,
      phone: String(req.body.phone || '').trim().slice(0, 40) || null,
      organization: String(req.body.organization || '').trim().slice(0, 160) || null,
      country,
      message: message.slice(0, 4000),
      newsletter_opt_in: req.body.newsletter_opt_in === 'true',
      consent_to_contact: true,
      source_page: 'Admin workspace',
      status,
      owner_user_id: activeOwner ? activeOwner.user_id : null,
    }).returning('inquiry_id');
    const id = created.inquiry_id;
    if (requestedPillar && await trx('pillars').where('pillar_id', requestedPillar).first()) {
      await trx('inquiry_pillars').insert({ inquiry_id: id, pillar_id: requestedPillar });
    }
    return id;
  });
  if (await triageTables()) triage.kick(inquiryId);
  if (activeOwner) mailer.inquiryAssigned(db, inquiryId, activeOwner.user_id, req.session.user).catch((e) => console.error('Email queue:', e.message));
  flash(req, 'Inquiry created.');
  res.redirect('/admin/inquiries?selected=' + inquiryId);
}));
// CSV export (admins only)
router.get('/inquiries.csv', ADMIN, wrap(async (req, res) => {
  const withTriage = await triageTables();
  const rows = await inquiryQuery(req.query, withTriage);
  if (withTriage && rows.length) {
    const support = await db('inquiry_support_types').whereIn('inquiry_id', rows.map((r) => r.inquiry_id));
    rows.forEach((r) => { r.support_types = support.filter((x) => x.inquiry_id === r.inquiry_id).map((x) => x.support_type).join('; '); });
  }
  const cols = ['inquiry_id', 'created_at', 'inquiry_type', 'full_name', 'email', 'phone', 'organization', 'country', 'pillar_names', 'support_types', 'giving_range', 'university_program', 'status', 'owner_name', 'value_flag', 'spam_flag', 'message'];
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [cols.join(',')].concat(rows.map((r) => cols.map((c) => esc(r[c] instanceof Date ? r[c].toISOString() : r[c])).join(','))).join('\n');
  res.set('Content-Type', 'text/csv');
  res.set('Content-Disposition', 'attachment; filename="srca-inquiries.csv"');
  res.send(csv);
}));

router.get('/inquiries/:id', wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10) || 0;
  const inquiry = await db('inquiries').where('inquiry_id', id).first();
  if (!inquiry) return res.status(404).render('error', { title: 'Not found', message: 'That inquiry does not exist.' });
  const [notes, staff, pillars, pillarOptions, others] = await Promise.all([
    db('inquiry_notes as n').join('users as u', 'u.user_id', 'n.user_id').where('n.inquiry_id', id).select('n.*', 'u.full_name').orderBy('n.created_at'),
    db('users').whereIn('role', ['admin', 'editor']).where('is_active', true).select('user_id', 'full_name'),
    db('inquiry_pillars as ip').join('pillars as p', 'p.pillar_id', 'ip.pillar_id').where('ip.inquiry_id', id).pluck('p.name'),
    db('pillars').orderBy('pillar_id'),
    // Same person's other messages, matched by email
    db('inquiries').whereRaw('lower(email) = lower(?)', [inquiry.email]).whereNot('inquiry_id', id).select('inquiry_id', 'created_at', 'status'),
  ]);
  const extras = await inquiryExtras(id, await triageTables());
  res.render('admin/inquiry', { title: 'Inquiry from ' + inquiry.full_name, inquiry, notes, staff, pillars, pillarOptions, others, support: extras.support, contacts: extras.contacts, options: OPTIONS });
}));
router.post('/inquiries/:id', EDIT, wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10) || 0;
  const current = await db('inquiries').where('inquiry_id', id).first();
  if (!current) return res.redirect('/admin/inquiries');
  const fullName = String(req.body.full_name || '').trim().slice(0, 120);
  const email = String(req.body.email || '').trim().toLowerCase().slice(0, 160);
  const inquiryType = TYPES.includes(req.body.inquiry_type) ? req.body.inquiry_type : '';
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  if (!fullName || !validEmail || !inquiryType) {
    flash(req, 'Enter a name, valid email address, and inquiry type.');
    return res.redirect('/admin/inquiries?selected=' + id);
  }

  const requestedOwner = parseInt(req.body.owner_user_id, 10) || null;
  const activeOwner = requestedOwner
    ? await db('users').where('user_id', requestedOwner).whereIn('role', ['admin', 'editor']).where('is_active', true).first()
    : null;
  if (requestedOwner && !activeOwner) {
    flash(req, 'Choose an active admin or editor as the record owner.');
    return res.redirect('/admin/inquiries?selected=' + id);
  }

  const requestedStatus = req.body.close_record === 'true' ? 'closed' : req.body.status;
  const update = {
    full_name: fullName,
    email,
    inquiry_type: inquiryType,
    status: STATUSES[requestedStatus] ? requestedStatus : current.status,
    owner_user_id: activeOwner ? activeOwner.user_id : null,
    updated_at: db.fn.now(),
  };
  const pillarsSubmitted = req.body.pillar_ids_present === '1';
  const rawPillarIds = Array.isArray(req.body.pillar_ids) ? req.body.pillar_ids : [req.body.pillar_ids];
  const requestedPillarIds = [...new Set(rawPillarIds.filter(Boolean).map((value) => parseInt(value, 10)).filter(Boolean))];
  const validPillarIds = pillarsSubmitted && requestedPillarIds.length
    ? await db('pillars').whereIn('pillar_id', requestedPillarIds).pluck('pillar_id')
    : [];

  await db.transaction(async (trx) => {
    await trx('inquiries').where('inquiry_id', id).update(update);
    if (pillarsSubmitted) {
      await trx('inquiry_pillars').where('inquiry_id', id).del();
      if (validPillarIds.length) {
        await trx('inquiry_pillars').insert(validPillarIds.map((pillarId) => ({ inquiry_id: id, pillar_id: pillarId })));
      }
    }
    if (String(req.body.note || '').trim()) {
      await trx('inquiry_notes').insert({ inquiry_id: id, user_id: req.session.user.id, note: req.body.note.trim().slice(0, 4000) });
    }
    // Log what staff chose next to the AI triage suggestion (how triage accuracy is measured)
    if (await triageTables()) {
      await triage.recordReview(trx, id, req.session.user.id, {
        type: inquiryType,
        pillars: pillarsSubmitted && validPillarIds.length ? validPillarIds.slice().sort((a, b) => a - b).join(',') : null,
        value: ['high', 'medium', 'low'].includes(req.body.triage_value) ? req.body.triage_value : null,
        spam: ['spam', 'not_spam'].includes(req.body.triage_spam) ? req.body.triage_spam : null,
        owner: activeOwner ? String(activeOwner.user_id) : null,
      });
    }
  });
  // New owner? Email them (not if they assigned it to themselves)
  if (activeOwner && activeOwner.user_id !== current.owner_user_id) {
    mailer.inquiryAssigned(db, id, activeOwner.user_id, req.session.user).catch((e) => console.error('Email queue:', e.message));
  }
  flash(req, 'Inquiry updated.');

  const returnParams = new URLSearchParams();
  [['q', 'return_q'], ['type', 'return_type'], ['status', 'return_status'], ['pillar', 'return_pillar'], ['owner', 'return_owner']].forEach(([key, field]) => {
    if (req.body[field]) returnParams.set(key, String(req.body[field]));
  });
  returnParams.set('selected', String(id));
  res.redirect('/admin/inquiries?' + returnParams.toString());
}));
// Extra people on a CRM record
router.post('/inquiries/:id/contacts', EDIT, wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10) || 0;
  const name = String(req.body.contact_name || '').trim().slice(0, 120);
  const email = String(req.body.contact_email || '').trim().toLowerCase().slice(0, 160);
  if (!name || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    flash(req, 'Enter a name for the extra contact (and a valid email if you add one).');
  } else if (await db('inquiries').where('inquiry_id', id).first()) {
    await db('inquiry_contacts').insert({
      inquiry_id: id, full_name: name, email: email || null,
      phone: String(req.body.contact_phone || '').trim().slice(0, 40) || null,
      role: String(req.body.contact_role || '').trim().slice(0, 120) || null,
      added_by: req.session.user.id,
    });
    flash(req, 'Contact added.');
  }
  res.redirect(String(req.body.back || '').startsWith('/admin/inquiries') ? req.body.back : `/admin/inquiries?selected=${id}`);
}));
router.post('/inquiries/:id/contacts/:cid/delete', EDIT, wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10) || 0;
  await db('inquiry_contacts').where({ inquiry_id: id, contact_id: parseInt(req.params.cid, 10) || 0 }).del();
  flash(req, 'Contact removed.');
  res.redirect(String(req.body.back || '').startsWith('/admin/inquiries') ? req.body.back : `/admin/inquiries?selected=${id}`);
}));
// Try sending an email again (e.g. after SES production access is approved)
router.post('/emails/:id/retry', EDIT, wrap(async (req, res) => {
  const e = await db('email_outbox').where('email_id', parseInt(req.params.id, 10) || 0).first();
  if (e) await mailer.retry(db, e.email_id);
  flash(req, 'Email queued to send again.');
  res.redirect(e && e.inquiry_id ? `/admin/inquiries?selected=${e.inquiry_id}` : '/admin/inquiries');
}));

// Run AI triage again (e.g. after the model finishes downloading)
router.post('/inquiries/:id/triage', EDIT, wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10) || 0;
  if (await triageTables()) await triage.triageInquiry(db, id);
  flash(req, 'Triage suggestions updated.');
  res.redirect(`/admin/inquiries?selected=${id}`);
}));

router.post('/inquiries/:id/delete', ADMIN, wrap(async (req, res) => {
  await db('inquiries').where('inquiry_id', parseInt(req.params.id, 10) || 0).del();
  flash(req, 'Inquiry deleted.');
  res.redirect('/admin/inquiries');
}));

// ---------- Projects & businesses (what field staff can pick) ----------
router.get('/projects', wrap(async (req, res) => {
  const [projects, pillars] = await Promise.all([
    db('projects as p').join('pillars as pl', 'pl.pillar_id', 'p.pillar_id').select('p.*', 'pl.name as pillar').orderBy('p.name'),
    db('pillars').orderBy('pillar_id'),
  ]);
  const drafts = await versions.ready(db) ? (await versions.overview(db, ['projects'])).projects : null;
  res.render('admin/projects', { title: 'Projects & businesses', projects, pillars, drafts });
}));

function projectFromBody(b) {
  const category = ['water', 'housing', 'education', 'business', 'humanitarian'].includes(b.category) ? b.category : 'water';
  const round = (v) => (v === '' || v === undefined || Number.isNaN(Number(v)) ? null : Math.round(Number(v) * 100) / 100);
  return {
    name: String(b.name || '').trim().slice(0, 120),
    pillar_id: parseInt(b.pillar_id, 10) || 1,
    category,
    project_type: category === 'business' ? 'business' : 'project',
    village: (b.village || '').trim() || null,
    province: (b.province || '').trim() || null,
    latitude: round(b.latitude),
    longitude: round(b.longitude),
    start_date: b.start_date || null,
    monthly_costs: b.monthly_costs === '' || b.monthly_costs === undefined ? null : Number(b.monthly_costs),
    description: (b.description || '').trim() || null,
    is_active: b.is_active !== 'false',
  };
}

router.post('/projects', EDIT, wrap(async (req, res) => {
  const p = projectFromBody(req.body);
  if (!p.name) { flash(req, 'Name is required.'); return res.redirect('/admin/projects'); }
  // Business profiles are on the public site, so new ones wait as drafts until an editor publishes them
  if (await versions.ready(db)) {
    await versions.saveDraft(db, { table: 'projects', rowId: null, action: 'create', data: p, userId: req.session.user.id });
    flash(req, `${p.name} saved as a draft. Press Publish to add it to the website and the field app.`);
    return res.redirect('/admin/projects');
  }
  await db('projects').insert(p);
  flash(req, `Added ${p.name}.`);
  res.redirect('/admin/projects');
}));

router.post('/projects/:id', EDIT, wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10) || 0;
  const p = projectFromBody(req.body);
  if (!p.name) { flash(req, 'Name is required.'); return res.redirect('/admin/projects'); }
  if (await versions.ready(db)) {
    await versions.saveDraft(db, { table: 'projects', rowId: id, action: 'update', data: p, userId: req.session.user.id });
    flash(req, 'Draft saved. The website hasn\'t changed yet: press Publish when it\'s ready.');
    return res.redirect('/admin/projects');
  }
  await db('projects').where('project_id', id).update(p);
  flash(req, 'Project saved.');
  res.redirect('/admin/projects');
}));

// ---------- Users (admins only) ----------
router.get('/users', ADMIN, wrap(async (req, res) => {
  const users = await db('users').select('user_id', 'full_name', 'email', 'role', 'is_active', 'mfa_enabled', 'created_at').orderBy('full_name');
  // How many phones each person is signed in on (field app)
  const phones = await db('field_tokens').whereNull('revoked_at').groupBy('user_id').select('user_id').count({ n: '*' }).catch(() => []);
  users.forEach((u) => { const p = phones.find((x) => x.user_id === u.user_id); u.phones = p ? Number(p.n) : 0; });
  res.render('admin/users', { title: 'Staff accounts', users, error: null });
}));

router.post('/users', ADMIN, wrap(async (req, res) => {
  const role = ['admin', 'editor', 'viewer', 'field'].includes(req.body.role) ? req.body.role : 'field';
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!req.body.full_name || !email || password.length < 10) {
    flash(req, 'Name, email and a password of at least 10 characters are required.');
    return res.redirect('/admin/users');
  }
  try {
    await db('users').insert({ full_name: req.body.full_name.trim(), email, role, password_hash: await bcrypt.hash(password, 12) });
    flash(req, `Account created for ${email}.`);
  } catch (err) {
    if (err.code === '23505') flash(req, 'That email already has an account.'); else throw err;
  }
  res.redirect('/admin/users');
}));

router.post('/users/:id', ADMIN, wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10) || 0;
  const update = {};
  if (['admin', 'editor', 'viewer', 'field'].includes(req.body.role)) update.role = req.body.role;
  if (req.body.is_active !== undefined) update.is_active = req.body.is_active === 'true';
  if (String(req.body.password || '').length >= 10) update.password_hash = await bcrypt.hash(req.body.password, 12);
  // Lost phone: an admin can switch MFA off so the person can set it up again
  if (req.body.reset_mfa === 'true') { update.mfa_enabled = false; update.mfa_secret = null; }
  if (id === req.session.user.id && (update.is_active === false || (update.role && update.role !== 'admin'))) {
    flash(req, "You can't remove your own admin access.");
  } else if (Object.keys(update).length || req.body.sign_out_phones === 'true') {
    if (Object.keys(update).length) await db('users').where('user_id', id).update(update);
    // Lost phone or new password: sign this person out of the field app on every phone.
    // Reports already saved on those phones wait until the person logs in there again.
    if (req.body.sign_out_phones === 'true' || update.password_hash) {
      await db('field_tokens').where('user_id', id).whereNull('revoked_at').update({ revoked_at: db.fn.now() }).catch(() => {});
    }
    flash(req, 'Account updated.');
  }
  res.redirect('/admin/users');
}));

// ---------- Delete (admins only) ----------
// Permanent deletes, for mistakes and test data. Each one is recorded in the audit log.
// When other records depend on this one, the database refuses the delete (foreign keys), so nothing
// is lost by accident, and we tell the admin the safe alternative instead.
async function removeOrExplain(req, res, { table, key, id, done, blocked, back }) {
  try {
    const n = await db(table).where(key, id).del();
    flash(req, n ? done : 'That record was already deleted.');
  } catch (err) {
    if (err.code !== '23503') throw err; // 23503 = other records still point at this one
    flash(req, blocked);
  }
  res.redirect(back);
}

// A field entry (its photos, voice notes and consent records go with it)
router.post('/entries/:id/delete', ADMIN, wrap(async (req, res) => removeOrExplain(req, res, {
  table: 'field_entries', key: 'entry_id', id: parseInt(req.params.id, 10) || 0,
  done: 'Field entry deleted, with its photos, voice notes and consent records. Public results update right away.',
  blocked: 'This entry could not be deleted because other records depend on it.',
  back: '/admin/entries',
})));

// A project or business, only while no field reports use it
router.post('/projects/:id/delete', ADMIN, wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10) || 0;
  if (await versions.ready(db)) await db('content_versions').where({ table_name: 'projects', row_id: id, status: 'draft' }).update({ status: 'discarded' });
  return removeOrExplain(req, res, {
    table: 'projects', key: 'project_id', id,
    done: 'Project deleted.',
    blocked: "This project has field reports, so deleting it would remove results. Set it to Inactive instead: it disappears from the field app but its results stay.",
    back: '/admin/projects',
  });
}));

// A staff account, only if it has no history (reports, reviews, inquiries, scores)
router.post('/users/:id/delete', ADMIN, wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10) || 0;
  if (id === req.session.user.id) { flash(req, "You can't delete your own account."); return res.redirect('/admin/users'); }
  return removeOrExplain(req, res, {
    table: 'users', key: 'user_id', id,
    done: 'Account deleted.',
    blocked: "This person has recorded, reviewed or owns records, so deleting the account would break that history. Set the account to Disabled instead: they can't sign in, and the history stays.",
    back: '/admin/users',
  });
}));

module.exports = router;

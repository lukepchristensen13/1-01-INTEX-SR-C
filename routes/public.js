// Public website pages + login
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db/knex');
const { getResults, getBusinesses } = require('../lib/results');
const totp = require('../lib/totp');
const crypto = require('crypto');
const site = require('../lib/site-data');
const audit = require('../lib/audit');

// Preview mode (npm run preview) has no database: forms just show their "thank you" page
const isPreview = () => process.env.SRCA_PREVIEW === '1';

const router = express.Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const OPTIONS = require('../lib/inquiry-options');
const triage = require('../lib/triage');
const mailer = require('../lib/mailer');

const INQUIRY_TYPES = {
  donor: 'Individual donor', funder: 'Foundation or funder', university: 'University',
  business: 'Business or NGO', volunteer: 'Volunteer or mentor', other: 'Other',
};

router.get('/', wrap(async (req, res) => {
  const [results, businesses, contacts] = await Promise.all([getResults(), getBusinesses(), site.getContacts()]);
  res.render('home', { title: 'Home', results, businesses: businesses.slice(0, 3), contacts });
}));

// Board and partners come from the database (Admin > Public info)
router.get('/about', wrap(async (req, res) => {
  const { board, partners } = await site.getAbout();
  res.render('about', { title: 'About us', board, partners });
}));

// Our work: an overview, then one page per pillar (/our-work/education, ...)
router.get('/our-work', wrap(async (req, res) => {
  const [pillars, results] = await Promise.all([site.getPillars(), isPreview() ? require('../lib/sample-data').results : getResults()]);
  res.render('our-work', { title: 'Our work', pillars, results });
}));

router.get('/our-work/:slug', wrap(async (req, res, next) => {
  const page = await site.getPillarPage(String(req.params.slug));
  if (!page) return next(); // unknown pillar -> 404 page
  res.render('pillar', { title: page.pillar.name, ...page });
}));

router.get('/impact-map', wrap(async (req, res) => {
  // The same pins as the map, also as a table: for screen readers, keyboards and phones where the map can't load
  const points = await site.getMapPoints().catch(() => []);
  points.sort((a, b) => String(a.name).localeCompare(String(b.name)));
  res.render('impact-map', { title: 'Impact map', points });
}));

router.get('/businesses', wrap(async (req, res) => {
  const [businesses, results] = await Promise.all([getBusinesses(), getResults()]);
  res.render('businesses', { title: 'Our businesses', businesses, results });
}));

router.get('/accountability', wrap(async (req, res) => {
  const data = await site.getAccountability();
  res.render('accountability', { title: 'Accountability', ...data });
}));

// PDFs uploaded by staff are stored in the database (survives server replacement on AWS)
router.get('/documents/:id', wrap(async (req, res) => {
  const doc = await db('documents').where({ document_id: parseInt(req.params.id, 10) || 0, is_published: true }).first();
  if (!doc) return res.status(404).render('error', { title: 'Document not found', message: 'That document is not available.' });
  if (doc.file_path) return res.redirect(doc.file_path);
  res.set('Content-Type', 'application/pdf');
  res.set('Content-Disposition', `inline; filename="${doc.title.replace(/[^\w .-]/g, '')}.pdf"`);
  res.set('Cache-Control', 'public, max-age=86400');
  res.send(doc.data);
}));

// ---------- Get involved: one path each for donors, universities and businesses ----------
// Each path explains what that visitor can do and ends at the inquiry form
// with the inquiry type already filled in (?type=...).
const PATHS = {
  donors: { title: 'For donors and funders', view: 'get-involved-donors' },
  universities: { title: 'For universities', view: 'get-involved-universities' },
  businesses: { title: 'For businesses and NGOs', view: 'get-involved-businesses' },
};
router.get('/get-involved', (req, res) => res.render('get-involved', { title: 'Get involved' }));
router.get('/get-involved/:who', wrap(async (req, res, next) => {
  const p = PATHS[req.params.who];
  if (!p) return next();
  const extra = req.params.who === 'universities' ? { problems: (await site.getProblems()).filter((x) => x.status === 'open') } : {};
  res.render(p.view, { title: p.title, ...extra });
}));

router.get('/accessibility', (req, res) => res.render('accessibility', { title: 'Accessibility' }));
router.get('/privacy', (req, res) => res.render('privacy', { title: 'Privacy policy' }));

// Cookie: remember that the visitor closed the privacy notice (1 year)
router.post('/privacy-ok', (req, res) => {
  res.cookie('srca_privacy_ok', '1', { maxAge: 365 * 24 * 3600 * 1000, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });
  res.redirect(req.get('referer') || '/');
});

// ---------- Contact / inquiry form ----------
router.get('/contact', wrap(async (req, res) => {
  const [pillars, contacts] = await Promise.all([db('pillars').orderBy('pillar_id'), site.getContacts()]);
  const type = INQUIRY_TYPES[req.query.type] ? req.query.type : '';
  // Remember which page sent them here (e.g. /get-involved/donors), stored as "source page"
  const from = (req.get('referer') || '').replace(/^https?:\/\/[^/]+/, '');
  res.render('contact', { title: 'Contact us', pillars, contacts, types: INQUIRY_TYPES, values: { inquiry_type: type, source_page: from.startsWith('/') ? from : '' }, errors: [], sent: req.query.sent === '1', options: OPTIONS });
}));

// Very small in-memory rate limit: 5 messages per hour per visitor
const recent = new Map();
function tooMany(ip) {
  const now = Date.now();
  const list = (recent.get(ip) || []).filter((t) => now - t < 3600 * 1000);
  list.push(now);
  recent.set(ip, list);
  return list.length > 5;
}

router.post('/contact', wrap(async (req, res) => {
  const v = req.body;
  // Honeypot: real people never see or fill the "website" field
  if (v.website) return res.redirect('/contact?sent=1');

  const errors = [];
  if (!INQUIRY_TYPES[v.inquiry_type]) errors.push('Tell us who you are.');
  if (!String(v.full_name || '').trim()) errors.push('Enter your name.');
  if (!/^\S+@\S+\.\S+$/.test(String(v.email || ''))) errors.push('Enter a valid email.');
  if (!OPTIONS.PLACES.has(String(v.country || ''))) errors.push('Choose your country or state.');
  if (OPTIONS.ORG_REQUIRED.includes(v.inquiry_type) && !String(v.organization || '').trim()) errors.push('Enter your organization and role.');
  const pillarIds = [].concat(v.pillars || []).map((x) => parseInt(x, 10)).filter(Boolean);
  if (!pillarIds.length) errors.push('Choose at least one area that interests you.');
  const supportTypes = [...new Set([].concat(v.support_types || []).filter((x) => OPTIONS.SUPPORT_TYPES[x]))];
  if (!supportTypes.length) errors.push('Choose at least one type of support.');
  const givingRange = OPTIONS.GIVING_TYPES.includes(v.inquiry_type) && OPTIONS.GIVING_RANGES[v.giving_range] ? v.giving_range : null;
  if (OPTIONS.GIVING_TYPES.includes(v.inquiry_type) && !givingRange) errors.push('Choose a giving range.');
  const program = v.inquiry_type === 'university' ? String(v.university_program || '').trim().slice(0, 160) : '';
  if (v.inquiry_type === 'university' && !program) errors.push('Enter your university and program.');
  if (!String(v.message || '').trim()) errors.push('Write a short message.');
  if (!v.consent_to_contact) errors.push('Please agree to be contacted so we can reply.');
  if (tooMany(req.ip)) errors.push('Too many messages from your connection. Please try again later.');

  if (errors.length) {
    const [pillars, contacts] = await Promise.all([db('pillars').orderBy('pillar_id'), site.getContacts()]);
    return res.status(400).render('contact', { title: 'Contact us', pillars, contacts, types: INQUIRY_TYPES, values: v, errors, sent: false, options: OPTIONS });
  }

  const newId = await db.transaction(async (trx) => {
    const [row] = await trx('inquiries').insert({
      inquiry_type: v.inquiry_type,
      full_name: v.full_name.trim().slice(0, 120),
      email: v.email.trim().toLowerCase().slice(0, 160),
      phone: (v.phone || '').trim().slice(0, 40) || null,
      organization: (v.organization || '').trim().slice(0, 160) || null,
      country: v.country.trim().slice(0, 80),
      message: v.message.trim().slice(0, 4000),
      newsletter_opt_in: Boolean(v.newsletter_opt_in),
      consent_to_contact: true,
      source_page: (v.source_page || req.get('referer') || '/contact').slice(0, 200),
      giving_range: givingRange,
      university_program: program || null,
    }).returning('inquiry_id');
    const id = row.inquiry_id ?? row;
    const validPillars = await trx('pillars').whereIn('pillar_id', pillarIds).pluck('pillar_id');
    if (validPillars.length) await trx('inquiry_pillars').insert(validPillars.map((p) => ({ inquiry_id: id, pillar_id: p })));
    await trx('inquiry_support_types').insert(supportTypes.map((t) => ({ inquiry_id: id, support_type: t })));
    return id;
  });
  // AI triage runs in the background: the visitor never waits for it
  triage.kick(newId);
  // Alert the team inbox (staff only; no automatic email goes to the sender): sent in the background
  mailer.inquiryReceived(db, newId).catch((e) => console.error('Email queue:', e.message));
  res.redirect('/contact?sent=1');
}));

// ---------- University project board ----------
// Open problems -> teams apply -> staff score against the rubric (admin site)
// -> approved teams get a private link to report progress at each milestone.
router.get('/university', wrap(async (req, res) => {
  const [problems, rubric] = await Promise.all([site.getProblems(), site.getRubric()]);
  res.render('university', { title: 'University project board', problems, rubric });
}));

router.get('/university/team/:token', wrap(async (req, res, next) => {
  const team = await site.getTeamByToken(String(req.params.token));
  if (!team) return next();
  res.render('university-team', { title: 'Team progress', team, token: String(req.params.token), errors: [], saved: req.query.saved === '1' });
}));

// A team submits the progress report for one milestone. Funding for that
// milestone is released by an SRCA admin after reading the report.
router.post('/university/team/:token/milestones/:seq', wrap(async (req, res, next) => {
  const token = String(req.params.token);
  const team = await site.getTeamByToken(token);
  if (!team) return next();
  const ms = team.milestones.find((m) => m.seq === parseInt(req.params.seq, 10));
  const text = String(req.body.report_text || '').trim();
  const errors = [];
  if (!ms) errors.push('That milestone does not exist.');
  else if (ms.status === 'released') errors.push('Funding for this milestone is already released, so its report is locked.');
  if (text.length < 20) errors.push('Write at least a few sentences about what your team did.');
  if (errors.length) return res.status(400).render('university-team', { title: 'Team progress', team, token, errors, saved: false });
  if (!isPreview()) {
    await db('milestones').where({ milestone_id: ms.milestone_id }).whereNot('status', 'released')
      .update({ report_text: text.slice(0, 5000), status: 'report_submitted', report_submitted_at: db.fn.now() });
  }
  res.redirect(`/university/team/${token}?saved=1`);
}));

router.get('/university/:id', wrap(async (req, res, next) => {
  const problem = await site.getProblem(parseInt(req.params.id, 10) || 0);
  if (!problem) return next();
  res.render('university-problem', { title: problem.title, problem, rubric: await site.getRubric(), values: {}, errors: [], sent: req.query.sent === '1' });
}));

router.post('/university/:id/apply', wrap(async (req, res, next) => {
  const id = parseInt(req.params.id, 10) || 0;
  const problem = await site.getProblem(id);
  if (!problem) return next();
  const v = req.body;
  if (v.website) return res.redirect(`/university/${id}?sent=1`); // honeypot (spam bots)

  const clean = (x, n) => String(x || '').trim().slice(0, n);
  const size = parseInt(v.team_size, 10);
  const errors = [];
  if (problem.status !== 'open') errors.push('This problem is no longer taking applications.');
  if (!clean(v.team_name, 120)) errors.push('Enter a team name.');
  if (!clean(v.university, 160)) errors.push('Enter your university.');
  if (!clean(v.program, 160)) errors.push('Enter your program or major.');
  if (!clean(v.lead_name, 120)) errors.push('Enter the team lead\'s name.');
  if (!/^\S+@\S+\.\S+$/.test(String(v.lead_email || ''))) errors.push('Enter a valid email for the team lead.');
  if (!(size >= 1 && size <= 12)) errors.push('Team size must be between 1 and 12.');
  if (clean(v.proposal, 6000).length < 80) errors.push('Tell us your plan in a few sentences (at least 80 characters).');
  if (!v.consent_to_contact) errors.push('Please agree to be contacted about your application.');
  if (tooMany(req.ip)) errors.push('Too many submissions from your connection. Please try again later.');
  if (errors.length) {
    return res.status(400).render('university-problem', { title: problem.title, problem, rubric: await site.getRubric(), values: v, errors, sent: false });
  }
  if (!isPreview()) {
    await db('team_applications').insert({
      problem_id: id,
      team_name: clean(v.team_name, 120),
      university: clean(v.university, 160),
      program: clean(v.program, 160),
      lead_name: clean(v.lead_name, 120),
      lead_email: clean(v.lead_email, 160).toLowerCase(),
      team_size: size,
      faculty_advisor: clean(v.faculty_advisor, 120) || null,
      proposal: clean(v.proposal, 6000),
      consent_to_contact: true,
    });
  }
  res.redirect(`/university/${id}?sent=1`);
}));

// ---------- Photos (stored in Postgres) ----------
router.get('/photos/:id', wrap(async (req, res) => {
  const photo = await db('entry_photos as ph')
    .join('field_entries as e', 'e.entry_id', 'ph.entry_id')
    .where('ph.photo_id', parseInt(req.params.id, 10) || 0)
    .select('ph.data', 'ph.mime_type', 'ph.is_public', 'e.review_status')
    .first();
  const staff = req.session.user && ['admin', 'editor', 'viewer'].includes(req.session.user.role);
  if (!photo || (!staff && !(photo.is_public && photo.review_status === 'approved'))) {
    return res.status(404).end();
  }
  res.set('Content-Type', photo.mime_type);
  res.set('Cache-Control', staff ? 'private, no-store' : 'public, max-age=86400');
  res.send(photo.data);
}));

// ---------- Staff login ----------
// Slow down password guessing: after 8 wrong tries for the same email or from
// the same connection, that email/connection must wait 15 minutes.
// (In memory, so it resets when the server restarts; the audit log keeps every failure.)
const failures = new Map();
const FAIL_LIMIT = 8;
const FAIL_WINDOW = 15 * 60 * 1000;
function recentFailures(key) {
  const now = Date.now();
  const list = (failures.get(key) || []).filter((t) => now - t < FAIL_WINDOW);
  failures.set(key, list);
  return list;
}
const lockedOut = (ip, email) => recentFailures(`ip:${ip}`).length >= FAIL_LIMIT || recentFailures(`em:${email}`).length >= FAIL_LIMIT;
function noteFailure(ip, email) {
  recentFailures(`ip:${ip}`).push(Date.now());
  recentFailures(`em:${email}`).push(Date.now());
}

router.get('/login', (req, res) => res.render('login', { title: 'Staff login', error: null, next: req.query.next || '/admin' }));

router.post('/login', wrap(async (req, res, nextFn) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const next = /^\/[^/]/.test(req.body.next || '') ? req.body.next : '/admin';
  if (lockedOut(req.ip, email)) {
    audit.log(req, { action: 'login_locked', label: email.slice(0, 160), status: 429 });
    return res.status(429).render('login', { title: 'Staff login', error: 'Too many wrong passwords. Wait 15 minutes, then try again.', next });
  }
  const user = await db('users').where({ email, is_active: true }).first();
  if (!user || !(await bcrypt.compare(String(req.body.password || ''), user.password_hash))) {
    noteFailure(req.ip, email);
    audit.log(req, { action: 'login_failed', label: email.slice(0, 160), status: 401 });
    return res.status(401).render('login', { title: 'Staff login', error: 'Email or password is wrong.', next });
  }
  const dest = user.role === 'field' && next.startsWith('/admin') ? '/field/' : next;
  req.session.regenerate((err) => {
    if (err) return nextFn(err);
    if (user.mfa_enabled) {
      // Password was right; now ask for the 6-digit code before logging in
      req.session.pendingMfa = { id: user.user_id, name: user.full_name, role: user.role, next: dest };
      return res.redirect('/login/mfa');
    }
    req.session.user = { id: user.user_id, name: user.full_name, role: user.role, mfa: false };
    audit.log(req, { action: 'login', userId: user.user_id, label: user.email, status: 302 });
    res.redirect(dest);
  });
}));

// ---------- Second step of login (MFA) ----------
router.get('/login/mfa', (req, res) => {
  if (!req.session.pendingMfa) return res.redirect('/login');
  res.render('login-mfa', { title: 'Enter your code', error: null });
});

router.post('/login/mfa', wrap(async (req, res) => {
  const pending = req.session.pendingMfa;
  if (!pending) return res.redirect('/login');
  const user = await db('users').where({ user_id: pending.id, is_active: true }).first();
  if (!user || !totp.verify(user.mfa_secret, req.body.code)) {
    noteFailure(req.ip, `mfa:${pending.id}`);
    if (lockedOut(req.ip, `mfa:${pending.id}`)) { delete req.session.pendingMfa; }
    audit.log(req, { action: 'mfa_failed', userId: pending.id, label: pending.name, status: 401 });
    return res.status(401).render('login-mfa', { title: 'Enter your code', error: "That code didn't work. Use the newest code in your authenticator app." });
  }
  delete req.session.pendingMfa;
  req.session.user = { id: user.user_id, name: user.full_name, role: user.role, mfa: true };
  audit.log(req, { action: 'login', userId: user.user_id, label: user.email, status: 302, details: { mfa: true } });
  res.redirect(pending.next);
}));

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/'));
});

module.exports = router;

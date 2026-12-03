// Admin screens added in December, kept apart from routes/admin.js so two
// teammates can work on the admin site without merge conflicts.
//   /admin/university   University project board: problems, applications,
//                       rubric scoring, decisions, milestones and fund release
//   /admin/content      Public info staff can edit without a developer:
//                       pillar pages, board, partners, contacts, money, documents
//   /admin/audit        Audit log of who changed or exported what (admins only)
// Roles: viewer = read only, editor = edit and score, admin = also delete,
// release funds and see the audit log.
const express = require('express');
const crypto = require('crypto');
const db = require('../db/knex');
const { requireRole } = require('../lib/auth');
const audit = require('../lib/audit');
const versions = require('../lib/content-versions');

const router = express.Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const STAFF = requireRole('admin', 'editor', 'viewer');
const EDIT = requireRole('admin', 'editor');
const ADMIN = requireRole('admin');
const isPreview = () => process.env.SRCA_PREVIEW === '1';
const flash = (req, msg) => { req.session.flash = msg; };
const back = (req, res, fallback) => res.redirect(req.get('referer') || fallback);

router.use(STAFF);
router.use((req, res, next) => {
  res.locals.canEdit = ['admin', 'editor'].includes(req.session.user.role);
  res.locals.isAdmin = req.session.user.role === 'admin';
  // Preview mode has no database: show the screens, but don't save anything
  if (isPreview() && req.method === 'POST') {
    flash(req, 'Preview mode: changes are not saved.');
    return back(req, res, '/admin');
  }
  next();
});

// Postgres rejected the data (e.g. a CHECK rule): tell staff in plain words
function friendly(err) {
  if (err.friendly) return err.message;
  if (err.code === '23505') return 'That would create a duplicate (the name or title is already used).';
  if (err.code === '23514' || err.code === '22P02' || err.code === '23502') return 'Some values were not valid. Check the numbers and required fields.';
  if (err.code === '23503') return 'That row is still used somewhere else, so it can\'t be removed. Hide it instead.';
  return null;
}

// ======================================================================
// University project board
// ======================================================================
router.get('/university', wrap(async (req, res) => {
  if (isPreview()) {
    const S = require('../lib/sample-site');
    return res.render('admin/university', {
      title: 'University board', pillars: require('../lib/sample-data').pillars,
      problems: S.problems.map((p) => ({ ...p, applications: p.problem_id === 1 ? 2 : 0 })),
      applications: [
        { application_id: 1, team_name: 'Cougar Consulting (sample)', university: 'BYU', problem: S.problems[0].title, status: 'approved', avg_score: 84, reviewers: 2, created_at: new Date('2027-01-20') },
        { application_id: 2, team_name: 'Island Data Lab (sample)', university: 'BYU-Hawaii', problem: S.problems[0].title, status: 'submitted', avg_score: null, reviewers: 0, created_at: new Date('2027-01-28') },
      ],
    });
  }
  const [pillars, problems, applications] = await Promise.all([
    db('pillars').orderBy('pillar_id'),
    db('university_problems as u').join('pillars as p', 'p.pillar_id', 'u.pillar_id')
      .leftJoin('team_applications as a', 'a.problem_id', 'u.problem_id')
      .groupBy('u.problem_id', 'p.name').orderBy('u.created_at', 'desc')
      .select('u.*', 'p.name as pillar').count({ applications: 'a.application_id' }),
    // Average total score across reviewers (each reviewer's total, then averaged)
    db.raw(`
      SELECT a.application_id, a.team_name, a.university, a.status, a.created_at, u.title AS problem,
             ROUND(AVG(t.total)) AS avg_score, COUNT(t.reviewer_id) AS reviewers
      FROM team_applications a
      JOIN university_problems u ON u.problem_id = a.problem_id
      LEFT JOIN (SELECT application_id, reviewer_id, SUM(points) AS total
                 FROM application_scores GROUP BY application_id, reviewer_id) t
             ON t.application_id = a.application_id
      GROUP BY a.application_id, u.title
      ORDER BY (a.status = 'submitted') DESC, a.created_at DESC`).then((r) => r.rows),
  ]);
  res.render('admin/university', { title: 'University board', pillars, problems, applications });
}));

const PROBLEM_FIELDS = (b) => ({
  title: String(b.title || '').trim().slice(0, 160),
  pillar_id: parseInt(b.pillar_id, 10),
  summary: String(b.summary || '').trim().slice(0, 300),
  details: String(b.details || '').trim(),
  skills: String(b.skills || '').trim().slice(0, 200) || null,
  funding_usd: Number(b.funding_usd),
  apply_by: b.apply_by || null,
  status: ['open', 'filled', 'closed'].includes(b.status) ? b.status : 'open',
});

router.post('/university/problems', EDIT, wrap(async (req, res) => {
  const row = PROBLEM_FIELDS(req.body);
  if (!row.title || !row.summary || !row.details || !(row.funding_usd >= 0) || !row.pillar_id) {
    flash(req, 'Fill in the title, pillar, summary, details and funding.');
    return res.redirect('/admin/university');
  }
  try { await db('university_problems').insert(row); flash(req, 'Problem posted to the public board.'); } catch (err) {
    if (!friendly(err)) throw err; flash(req, friendly(err));
  }
  res.redirect('/admin/university');
}));

router.post('/university/problems/:id', EDIT, wrap(async (req, res) => {
  const row = PROBLEM_FIELDS(req.body);
  try {
    await db('university_problems').where({ problem_id: parseInt(req.params.id, 10) || 0 }).update(row);
    flash(req, 'Problem saved.');
  } catch (err) { if (!friendly(err)) throw err; flash(req, friendly(err)); }
  res.redirect('/admin/university');
}));

// Delete a problem (admins), only if no team has applied to it
router.post('/university/problems/:id/delete', ADMIN, wrap(async (req, res) => {
  try {
    const n = await db('university_problems').where('problem_id', parseInt(req.params.id, 10) || 0).del();
    flash(req, n ? 'Problem deleted.' : 'That problem was already deleted.');
  } catch (err) {
    if (err.code !== '23503') throw err;
    flash(req, 'Teams have applied to this problem, so it can\'t be deleted. Close it instead (Edit → Status).');
  }
  res.redirect('/admin/university');
}));

// Delete a team application (admins). Its scores and milestones go with it, so it is refused
// once any funding has been released: that money must stay on record.
router.post('/university/applications/:id/delete', ADMIN, wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10) || 0;
  const paid = await db('milestones').where('application_id', id).whereNotNull('released_at').first();
  if (paid) {
    flash(req, 'Funding has been released to this team, so the application must stay on record. Decline it instead.');
    return res.redirect(`/admin/university/applications/${id}`);
  }
  await db('team_applications').where('application_id', id).del();
  flash(req, 'Application deleted, with its scores and milestones.');
  res.redirect('/admin/university');
}));

router.get('/university/applications/:id', wrap(async (req, res, next) => {
  const id = parseInt(req.params.id, 10) || 0;
  if (isPreview()) {
    const S = require('../lib/sample-site');
    return res.render('admin/application', {
      title: 'Application', rubric: S.rubric, myScores: {}, myComments: {},
      app: { application_id: 1, team_name: 'Cougar Consulting (sample)', university: 'Brigham Young University', program: 'Information Systems', lead_name: 'Sample Student', lead_email: 'student@example.edu', team_size: 4, faculty_advisor: 'Sample Professor', proposal: 'We will interview feed suppliers and market vendors, build a 12-month cash-flow model, and hand over a one-page weekly tracking sheet.', status: 'approved', problem: S.problems[0].title, problem_id: 1, access_token: 'preview', created_at: new Date() },
      reviews: [{ reviewer: 'Solomon Rise & Care Admin', total: 86 }, { reviewer: '[Editor name]', total: 82 }],
      milestones: S.team.milestones, teamLink: '/university/team/preview',
    });
  }
  const app = await db('team_applications as a').join('university_problems as u', 'u.problem_id', 'a.problem_id')
    .where('a.application_id', id).first('a.*', 'u.title as problem');
  if (!app) return next();
  const [rubric, mine, reviews, milestones] = await Promise.all([
    db('rubric_criteria').orderBy(['sort_order', 'criterion_id']),
    db('application_scores').where({ application_id: id, reviewer_id: req.session.user.id }),
    db('application_scores as s').join('users as u', 'u.user_id', 's.reviewer_id')
      .where('s.application_id', id).groupBy('u.user_id', 'u.full_name')
      .select('u.full_name as reviewer').sum({ total: 's.points' }),
    db('milestones').where({ application_id: id }).orderBy('seq'),
  ]);
  const myScores = Object.fromEntries(mine.map((s) => [s.criterion_id, s.points]));
  const myComments = Object.fromEntries(mine.map((s) => [s.criterion_id, s.comment || '']));
  res.render('admin/application', {
    title: `Application: ${app.team_name}`, app, rubric, myScores, myComments, reviews, milestones,
    teamLink: app.access_token ? `${req.app.locals.publicUrl || `${req.protocol}://${req.get('host')}`}/university/team/${app.access_token}` : null,
  });
}));

// Each reviewer scores every rubric criterion; saving again updates their scores
router.post('/university/applications/:id/score', EDIT, wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10) || 0;
  const rubric = await db('rubric_criteria');
  const rows = [];
  for (const c of rubric) {
    const pts = parseInt(req.body[`points_${c.criterion_id}`], 10);
    if (!(pts >= 0 && pts <= c.max_points)) {
      flash(req, `Give "${c.name}" a score from 0 to ${c.max_points}.`);
      return res.redirect(`/admin/university/applications/${id}`);
    }
    rows.push({ application_id: id, criterion_id: c.criterion_id, reviewer_id: req.session.user.id, points: pts,
      comment: String(req.body[`comment_${c.criterion_id}`] || '').trim().slice(0, 300) || null, scored_at: db.fn.now() });
  }
  await db('application_scores').insert(rows)
    .onConflict(['application_id', 'criterion_id', 'reviewer_id']).merge(['points', 'comment', 'scored_at']);
  flash(req, 'Your scores were saved.');
  res.redirect(`/admin/university/applications/${id}`);
}));

// Approve or decline. Approving creates the team's private progress link.
router.post('/university/applications/:id/decide', EDIT, wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10) || 0;
  const decision = req.body.decision === 'approved' ? 'approved' : 'declined';
  await db.transaction(async (trx) => {
    const app = await trx('team_applications').where({ application_id: id }).first();
    if (!app) return;
    await trx('team_applications').where({ application_id: id }).update({
      status: decision,
      access_token: decision === 'approved' ? (app.access_token || crypto.randomBytes(24).toString('hex')) : app.access_token,
      decided_by: req.session.user.id, decided_at: trx.fn.now(),
    });
    if (decision === 'approved') await trx('university_problems').where({ problem_id: app.problem_id }).update({ status: 'filled' });
  });
  flash(req, decision === 'approved'
    ? 'Approved. Add the milestones, then email the team their private progress link (shown below).'
    : 'Application declined.');
  res.redirect(`/admin/university/applications/${id}`);
}));

router.post('/university/applications/:id/milestones', EDIT, wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10) || 0;
  const title = String(req.body.title || '').trim().slice(0, 120);
  const amount = Number(req.body.amount_usd);
  if (!title || !req.body.due_date || !(amount >= 0)) {
    flash(req, 'Enter a title, due date and amount for the milestone.');
    return res.redirect(`/admin/university/applications/${id}`);
  }
  const [{ max }] = await db('milestones').where({ application_id: id }).max({ max: 'seq' });
  await db('milestones').insert({ application_id: id, seq: (max || 0) + 1, title, due_date: req.body.due_date, amount_usd: amount });
  flash(req, 'Milestone added.');
  res.redirect(`/admin/university/applications/${id}`);
}));

// Funding is released only after that milestone's progress report arrives
router.post('/university/milestones/:id/release', ADMIN, wrap(async (req, res) => {
  const ms = await db('milestones').where({ milestone_id: parseInt(req.params.id, 10) || 0 }).first();
  if (!ms) return res.redirect('/admin/university');
  const n = await db('milestones').where({ milestone_id: ms.milestone_id, status: 'report_submitted' })
    .update({ status: 'released', released_by: req.session.user.id, released_at: db.fn.now() });
  flash(req, n ? `Funding for milestone ${ms.seq} marked as released.` : 'Funding can only be released after the team submits the progress report.');
  res.redirect(`/admin/university/applications/${ms.application_id}`);
}));

// ======================================================================
// Public info: content staff can edit without a developer
// ======================================================================
// Each table is described once here; one generic screen lists, edits and adds rows.
// Field: [column, label, type, maxLength/options, required]
const TABLES = {
  pillars: {
    label: 'Pillar pages', key: 'pillar_id', order: ['pillar_id'], noCreate: true, noDelete: true,
    help: 'Text on each Our work page. Put one goal per line.',
    fields: [['name', 'Name', 'text', 60, true], ['summary', 'Short summary', 'text', 300, true], ['tagline', 'Tagline', 'text', 160],
      ['goals', 'Goals (one per line)', 'textarea', 2000], ['image', 'Photo path (e.g. /img/crew.jpg)', 'text', 200]],
  },
  board_members: {
    label: 'Board & leadership', key: 'member_id', order: ['sort_order', 'member_id'],
    help: 'Shown on the About page.',
    fields: [['full_name', 'Name', 'text', 120, true], ['role', 'Role', 'text', 120, true], ['bio', 'Short bio', 'textarea', 600],
      ['sort_order', 'Order', 'number'], ['is_active', 'Show on site', 'bool']],
  },
  partners: {
    label: 'Partners', key: 'partner_id', order: ['sort_order', 'partner_id'],
    help: 'Shown on the About page. Use "in discussion" for partnerships that aren\'t final.',
    fields: [['name', 'Name', 'text', 160, true], ['partner_type', 'Type', 'select', ['church', 'funder', 'university', 'ngo', 'business'], true],
      ['description', 'What they do with Solomon Rise & Care', 'textarea', 400, true], ['url', 'Website', 'text', 300],
      ['status', 'Status', 'select', ['active', 'in_discussion'], true], ['sort_order', 'Order', 'number'], ['is_active', 'Show on site', 'bool']],
  },
  contact_people: {
    label: 'Contact people', key: 'contact_id', order: ['sort_order', 'contact_id'],
    help: 'The named people on the Contact page. The first one also appears on the home page.',
    fields: [['full_name', 'Name', 'text', 120, true], ['role', 'Role', 'text', 120, true], ['helps_with', 'Helps with', 'text', 200, true],
      ['email', 'Email', 'text', 160], ['phone', 'Phone', 'text', 40], ['location', 'Location', 'text', 120],
      ['sort_order', 'Order', 'number'], ['is_active', 'Show on site', 'bool']],
  },
  fund_allocations: {
    label: 'Where the money goes', key: 'allocation_id', order: [{ column: 'fiscal_year', order: 'desc' }, 'allocation_id'],
    help: 'The Accountability page shows the latest year. Untick "estimate" once the year\'s accounts are final.',
    fields: [['fiscal_year', 'Year', 'number', null, true], ['category', 'Category', 'text', 60, true], ['amount_usd', 'Amount (USD)', 'number', null, true],
      ['note', 'What it pays for', 'text', 200], ['is_estimate', 'Estimate', 'bool']],
  },
  documents: {
    label: 'Reports & governance documents', key: 'document_id', order: [{ column: 'doc_year', order: 'desc' }, 'title'],
    help: 'Upload a PDF below, or point to a file shipped in public/docs. Untick "published" to take a document down.',
    fields: [['title', 'Title', 'text', 160, true], ['doc_type', 'Type', 'select', ['annual_report', 'donor_report', 'governance', 'policy'], true],
      ['doc_year', 'Year', 'number'], ['summary', 'Summary', 'text', 300], ['file_path', 'File path (if not uploaded)', 'text', 200],
      ['is_published', 'Published', 'bool']],
  },
};

// Turn a submitted form into a clean row, or a list of problems
function readRow(cfg, body) {
  const row = {}; const errors = [];
  for (const [col, label, type, extra, required] of cfg.fields) {
    let v = body[col];
    if (type === 'bool') { row[col] = v === '1' || v === 'on'; continue; }
    v = String(v === undefined ? '' : v).trim();
    if (!v) { if (required) errors.push(`${label} is required.`); row[col] = null; continue; }
    if (type === 'number') {
      const n = Number(v);
      if (!Number.isFinite(n)) { errors.push(`${label} must be a number.`); continue; }
      row[col] = n;
    } else if (type === 'select') {
      if (!extra.includes(v)) { errors.push(`Choose a valid ${label.toLowerCase()}.`); continue; }
      row[col] = v;
    } else {
      row[col] = extra ? v.slice(0, extra) : v;
    }
  }
  if (row.url && !/^https?:\/\//.test(row.url)) errors.push('Website must start with http:// or https://');
  if (row.file_path && !/^\/docs\/[\w.-]+\.pdf$/.test(row.file_path)) errors.push('File path must look like /docs/name.pdf');
  if (row.image && !/^\/img\/[\w.-]+\.(jpg|jpeg|png|webp)$/.test(row.image)) errors.push('Photo path must look like /img/name.jpg');
  return { row, errors };
}

router.get('/content', wrap(async (req, res) => {
  const data = {};
  if (isPreview()) {
    const S = require('../lib/sample-site');
    Object.assign(data, {
      pillars: S.pillars.map((p) => ({ ...p, goals: p.goals.join('\n') })), board_members: S.board.map((b, i) => ({ ...b, sort_order: i + 1, is_active: true })),
      partners: S.partners.map((p, i) => ({ ...p, sort_order: i + 1, is_active: true })), contact_people: S.contacts.map((c, i) => ({ ...c, sort_order: i + 1, is_active: true })),
      fund_allocations: S.accountability.allocations.map((a) => ({ ...a, fiscal_year: 2026, amount_usd: a.amount, is_estimate: true })),
      documents: S.accountability.documents.map((d) => ({ ...d, is_published: true })),
    });
  } else {
    for (const [name, cfg] of Object.entries(TABLES)) {
      const cols = [cfg.key, ...cfg.fields.map((f) => f[0])];
      // eslint-disable-next-line no-await-in-loop
      data[name] = await db(name).select(name === 'documents' ? [...cols, db.raw('data IS NOT NULL AS uploaded')] : cols).orderBy(cfg.order);
    }
  }
  const drafts = !isPreview() && await versions.ready(db) ? await versions.overview(db, Object.keys(TABLES)) : null;
  res.render('admin/content', { title: 'Public info', tables: TABLES, data, open: req.query.open || '', drafts });
}));

router.post('/content/:table', EDIT, wrap(async (req, res, next) => {
  const cfg = TABLES[req.params.table];
  if (!cfg || cfg.noCreate) return next();
  const { row, errors } = readRow(cfg, req.body);
  if (req.params.table === 'documents' && !row.file_path) errors.push('Give a file path, or use "Upload a PDF" instead.');
  if (errors.length) { flash(req, errors.join(' ')); return res.redirect(`/admin/content?open=${req.params.table}`); }
  if (await versions.ready(db)) {
    await versions.saveDraft(db, { table: req.params.table, rowId: null, action: 'create', data: row, userId: req.session.user.id });
    flash(req, `Saved as a draft in ${cfg.label}. Press Publish to put it on the website.`);
    return res.redirect(`/admin/content?open=${req.params.table}`);
  }
  try { await db(req.params.table).insert(row); flash(req, `Added to ${cfg.label}.`); } catch (err) {
    if (!friendly(err)) throw err; flash(req, friendly(err));
  }
  res.redirect(`/admin/content?open=${req.params.table}`);
}));

// Upload a PDF (sent by the small script on the Public info page).
// Stored in the database like photos, so it survives AWS replacing a server.
router.post('/content/documents/upload', EDIT,
  express.raw({ type: 'application/pdf', limit: '8mb' }),
  wrap(async (req, res) => {
    const buf = req.body;
    const title = String(req.query.title || '').trim().slice(0, 160);
    const type = String(req.query.doc_type || '');
    if (!Buffer.isBuffer(buf) || buf.length < 5 || buf.slice(0, 5).toString() !== '%PDF-') {
      return res.status(400).json({ error: 'Please choose a PDF file (8 MB or smaller).' });
    }
    if (!title || !TABLES.documents.fields[1][3].includes(type)) return res.status(400).json({ error: 'Enter a title and type first.' });
    const drafts = await versions.ready(db);
    const doc = { title, doc_type: type, doc_year: parseInt(req.query.doc_year, 10) || null, summary: String(req.query.summary || '').trim().slice(0, 300) || null };
    try {
      // With drafts on, the PDF is stored hidden and a draft "publish this document" waits for an editor
      const [row] = await db('documents').insert({ ...doc, data: buf, size_kb: Math.ceil(buf.length / 1024), is_published: !drafts }).returning('document_id');
      if (drafts) {
        await versions.saveDraft(db, { table: 'documents', rowId: row.document_id ?? row, action: 'update', data: { ...doc, file_path: null, is_published: true }, userId: req.session.user.id });
      }
    } catch (err) {
      if (!friendly(err)) throw err;
      return res.status(400).json({ error: friendly(err) });
    }
    req.session.flash = drafts ? `Uploaded "${title}" as a draft. Press Publish to put it on the Accountability page.` : `Uploaded "${title}". It is now on the Accountability page.`;
    res.json({ ok: true });
  }));

router.post('/content/:table/:id', EDIT, wrap(async (req, res, next) => {
  const cfg = TABLES[req.params.table];
  if (!cfg) return next();
  const { row, errors } = readRow(cfg, req.body);
  if (errors.length) { flash(req, errors.join(' ')); return res.redirect(`/admin/content?open=${req.params.table}`); }
  const id = parseInt(req.params.id, 10) || 0;
  if (await versions.ready(db)) {
    await versions.saveDraft(db, { table: req.params.table, rowId: id, action: 'update', data: row, userId: req.session.user.id });
    flash(req, 'Draft saved. The website hasn\'t changed yet: press Publish when it\'s ready.');
    return res.redirect(`/admin/content?open=${req.params.table}#row-${req.params.table}-${id}`);
  }
  try {
    await db(req.params.table).where(cfg.key, id).update(row);
    flash(req, `Saved. The public site shows the change right away.`);
  } catch (err) { if (!friendly(err)) throw err; flash(req, friendly(err)); }
  res.redirect(`/admin/content?open=${req.params.table}`);
}));

router.post('/content/:table/:id/delete', ADMIN, wrap(async (req, res, next) => {
  const cfg = TABLES[req.params.table];
  if (!cfg || cfg.noDelete) return next();
  const id = parseInt(req.params.id, 10) || 0;
  if (await versions.ready(db)) {
    const current = await db(req.params.table).where(cfg.key, id).first(cfg.fields.map((f) => f[0]));
    if (current) await versions.saveDraft(db, { table: req.params.table, rowId: id, action: 'delete', data: current, userId: req.session.user.id });
    flash(req, 'Deletion saved as a draft. Press Publish to remove it from the website.');
    return res.redirect(`/admin/content?open=${req.params.table}`);
  }
  try {
    await db(req.params.table).where(cfg.key, id).del();
    flash(req, 'Deleted.');
  } catch (err) { if (!friendly(err)) throw err; flash(req, friendly(err)); }
  res.redirect(`/admin/content?open=${req.params.table}`);
}));

// ---------- Drafts: publish, discard, restore an old version ----------
// Shared by Public info and Projects & businesses. "back" says which screen to return to.
const backTo = (req, table) => (table === 'projects' ? '/admin/projects' : `/admin/content?open=${table}`);

router.post('/versions/:vid/publish', EDIT, wrap(async (req, res) => {
  const v = await db('content_versions').where('version_id', parseInt(req.params.vid, 10) || 0).first();
  if (!v) return res.redirect('/admin/content');
  try {
    const done = await versions.publish(db, v.version_id, req.session.user.id);
    flash(req, done ? (done.action === 'delete' ? 'Published: removed from the website.' : 'Published. The website now shows this version.') : 'That draft was already published or discarded.');
  } catch (err) { if (!friendly(err)) throw err; flash(req, friendly(err)); }
  res.redirect(backTo(req, v.table_name));
}));
router.post('/versions/:vid/discard', EDIT, wrap(async (req, res) => {
  const v = await db('content_versions').where('version_id', parseInt(req.params.vid, 10) || 0).first();
  if (!v) return res.redirect('/admin/content');
  await versions.discard(db, v.version_id);
  flash(req, 'Draft discarded. The website is unchanged.');
  res.redirect(backTo(req, v.table_name));
}));
router.post('/versions/:vid/restore', EDIT, wrap(async (req, res) => {
  const r = await versions.restore(db, parseInt(req.params.vid, 10) || 0, req.body.which === 'previous' ? 'previous' : 'version', req.session.user.id);
  if (!r) { flash(req, 'That version can\'t be restored.'); return res.redirect('/admin/content'); }
  flash(req, 'Old version copied into a draft. Check it, then press Publish.');
  res.redirect(backTo(req, r.table));
}));

// ======================================================================
// Audit log (admins only)
// ======================================================================
async function auditRows(q, limit) {
  let query = db('audit_log').orderBy('created_at', 'desc').limit(limit);
  if (q.action) query = query.where('action', String(q.action));
  if (q.who) query = query.whereILike('user_label', `%${String(q.who).slice(0, 80)}%`);
  if (q.from) query = query.where('created_at', '>=', String(q.from));
  if (q.to) query = query.where('created_at', '<', db.raw("?::date + 1", [String(q.to)]));
  return query;
}

router.get('/audit', ADMIN, wrap(async (req, res) => {
  const q = req.query;
  if (isPreview()) {
    const now = Date.now();
    const rows = [
      { created_at: new Date(now - 6e5), user_label: 'Solomon Rise & Care Admin', action: 'export', method: 'GET', path: '/admin/inquiries.csv', details: { filters: '{"status":"new"}' }, status_code: 200, ip: '203.0.113.5' },
      { created_at: new Date(now - 36e5), user_label: '[Editor name]', action: 'review', method: 'POST', path: '/admin/entries/10/review', details: { review_status: 'approved' }, status_code: 302, ip: '203.0.113.9' },
      { created_at: new Date(now - 72e5), user_label: 'Mary K. (sample)', action: 'field_sync', method: 'POST', path: '/api/field/entries', details: { entry_type: 'story' }, status_code: 201, ip: '202.0.2.40' },
      { created_at: new Date(now - 9e6), user_label: 'unknown@example.com', action: 'login_failed', method: 'POST', path: '/login', details: null, status_code: 401, ip: '198.51.100.7' },
    ];
    return res.render('admin/audit', { title: 'Audit log', rows, q, actions: ['login', 'login_failed', 'export', 'review', 'update', 'field_sync'] });
  }
  const [rows, actions] = await Promise.all([
    auditRows(q, 300),
    db('audit_log').distinct('action').orderBy('action').pluck('action'),
  ]);
  res.render('admin/audit', { title: 'Audit log', rows, q, actions });
}));

// Exporting the audit log is itself logged by the audit middleware
router.get('/audit.csv', ADMIN, wrap(async (req, res) => {
  const rows = isPreview() ? [] : await auditRows(req.query, 50000);
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : (typeof v === 'object' && !(v instanceof Date) ? JSON.stringify(v) : String(v instanceof Date ? v.toISOString() : v));
    // Stop spreadsheet formula injection, then quote
    const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const head = ['created_at', 'user_label', 'action', 'method', 'path', 'details', 'status_code', 'ip'];
  const csv = [head.join(','), ...rows.map((r) => head.map((h) => esc(r[h])).join(','))].join('\r\n');
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="srca-audit-log-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send(csv);
}));

module.exports = router;
// Exposed for tests
module.exports.readRow = readRow;
module.exports.TABLES = TABLES;

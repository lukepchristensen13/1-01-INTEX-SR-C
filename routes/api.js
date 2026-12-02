// JSON API used by the field app (and the public map)
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db/knex');
const { requireLogin } = require('../lib/auth');
const totp = require('../lib/totp');

const router = express.Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ENTRY_TYPES = ['visit', 'people_served', 'business_metrics', 'story'];

// Round to 2 decimals (~1 km) so exact homes are never stored or shown
const roundCoord = (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Math.round(Number(v) * 100) / 100);
const intOrNull = (v) => (v === null || v === undefined || v === '' ? null : Math.max(0, parseInt(v, 10) || 0));
const numOrNull = (v) => (v === null || v === undefined || v === '' ? null : Math.max(0, Number(v) || 0));

// ---------- Public map data ----------
// One pin per project that has an approved entry
router.get('/map/points', wrap(async (req, res) => {
  const rows = await db.raw(`
    SELECT p.project_id, p.name, p.category, p.project_type, p.village, p.province, p.description,
           p.latitude, p.longitude,
           MAX(e.entry_date) AS last_update,
           SUM(COALESCE(e.people_served, 0)) AS people_served,
           (SELECT ph.photo_id FROM entry_photos ph
              JOIN field_entries e2 ON e2.entry_id = ph.entry_id
             WHERE e2.project_id = p.project_id AND e2.review_status = 'approved' AND ph.is_public
             ORDER BY ph.photo_id DESC LIMIT 1) AS photo_id
    FROM projects p
    JOIN field_entries e ON e.project_id = p.project_id AND e.review_status = 'approved'
    WHERE p.latitude IS NOT NULL AND p.longitude IS NOT NULL
    GROUP BY p.project_id`);
  res.set('Cache-Control', 'public, max-age=300');
  res.json(rows.rows.map((r) => ({
    id: r.project_id,
    name: r.name,
    category: r.category,
    type: r.project_type,
    place: [r.village, r.province].filter(Boolean).join(', '),
    description: r.description,
    lat: Number(r.latitude),
    lng: Number(r.longitude),
    lastUpdate: r.last_update,
    peopleServed: Number(r.people_served) || 0,
    photo: r.photo_id ? `/photos/${r.photo_id}` : null,
  })));
}));

// ---------- Field app login ----------
router.post('/field/login', wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const user = await db('users').where({ email, is_active: true }).first();
  if (!user || !(await bcrypt.compare(String(req.body.password || ''), user.password_hash))) {
    return res.status(401).json({ error: 'Email or password is wrong.' });
  }
  if (user.mfa_enabled && !totp.verify(user.mfa_secret, req.body.code)) {
    return res.status(401).json({ error: 'Type the 6-digit code from your authenticator app.', mfaRequired: true });
  }
  req.session.user = { id: user.user_id, name: user.full_name, role: user.role, mfa: Boolean(user.mfa_enabled) };
  res.json({ user: req.session.user });
}));

router.get('/field/me', (req, res) => {
  if (!req.session.user) return res.status(401).json({ error: 'Please log in.' });
  res.json({ user: req.session.user });
});

// Projects and businesses for the dropdown (the phone caches this for offline use)
router.get('/field/projects', requireLogin, wrap(async (req, res) => {
  const projects = await db('projects as p')
    .join('pillars as pl', 'pl.pillar_id', 'p.pillar_id')
    .where('p.is_active', true)
    .select('p.project_id as id', 'p.name', 'p.category', 'p.project_type as type', 'p.village', 'p.province', 'pl.name as pillar')
    .orderBy(['p.project_type', 'p.name']);
  res.json(projects);
}));

// The current user's recent entries and their review status
router.get('/field/my-entries', requireLogin, wrap(async (req, res) => {
  const rows = await db('field_entries as e')
    .join('projects as p', 'p.project_id', 'e.project_id')
    .where('e.recorded_by', req.session.user.id)
    .select('e.client_uuid', 'e.entry_type', 'e.entry_date', 'e.review_status', 'e.review_comment', 'p.name as project')
    .orderBy('e.created_at', 'desc')
    .limit(30);
  res.json(rows);
}));

// Water stations with no approved visit in 90+ days (alert on the app home screen)
router.get('/field/overdue', requireLogin, wrap(async (req, res) => {
  const rows = await db.raw(`
    SELECT p.project_id, p.name, p.village, MAX(e.entry_date) AS last_visit
    FROM projects p
    LEFT JOIN field_entries e ON e.project_id = p.project_id AND e.review_status = 'approved'
    WHERE p.category = 'water' AND p.is_active
    GROUP BY p.project_id
    HAVING MAX(e.entry_date) IS NULL OR MAX(e.entry_date) < CURRENT_DATE - INTERVAL '90 days'
    ORDER BY last_visit NULLS FIRST`);
  res.json(rows.rows);
}));

// ---------- Receive one entry from the phone ----------
// Safe to send twice: the phone's client_uuid makes it idempotent, so a
// retry after a dropped connection never creates a duplicate.
router.post('/field/entries', requireLogin, wrap(async (req, res) => {
  const b = req.body || {};
  const errors = [];

  if (!UUID_RE.test(b.client_uuid || '')) errors.push('Missing entry id.');
  if (!ENTRY_TYPES.includes(b.entry_type)) errors.push('Pick an entry type.');
  const projectId = parseInt(b.project_id, 10);
  if (!projectId) errors.push('Pick a project or business.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.entry_date || '')) errors.push('Date is missing.');

  const photos = Array.isArray(b.photos) ? b.photos.slice(0, 6) : [];
  const consents = (Array.isArray(b.consents) ? b.consents : [])
    .filter((c) => c && String(c.person_name || '').trim());

const noPeople = b.photos_without_people === true;
  if (((photos.length && !noPeople) || b.entry_type === 'story') && consents.length === 0) {
    errors.push('Record consent for each person in the photos or story.');
  }
  for (const c of consents) {
    if (c.is_child && !String(c.guardian_name || '').trim()) {
      errors.push(`A guardian must agree for ${c.person_name}.`);
    }
  }
  if (errors.length) return res.status(400).json({ errors });

  // Already received? Return it instead of saving again.
  const existing = await db('field_entries').where({ client_uuid: b.client_uuid }).first();
  if (existing) return res.json({ ok: true, entry_id: existing.entry_id, duplicate: true });

  const entryId = await db.transaction(async (trx) => {
    const [row] = await trx('field_entries').insert({
      client_uuid: b.client_uuid,
      project_id: projectId,
      entry_type: b.entry_type,
      entry_date: b.entry_date,
      latitude: roundCoord(b.latitude),
      longitude: roundCoord(b.longitude),
      people_served: intOrNull(b.people_served),
      employees: intOrNull(b.employees),
      hours_worked: intOrNull(b.hours_worked),
      monthly_revenue: numOrNull(b.monthly_revenue),
      graduate_started_business: Boolean(b.graduate_started_business),
      note: String(b.note || '').slice(0, 2000) || null,
      recorded_by: req.session.user.id,
    }).returning('entry_id');
    const id = row.entry_id ?? row;

    if (consents.length) {
      await trx('consents').insert(consents.map((c) => ({
        entry_id: id,
        person_name: String(c.person_name).trim().slice(0, 120),
        consent_given: Boolean(c.consent_given),
        is_child: Boolean(c.is_child),
        guardian_name: c.is_child ? String(c.guardian_name).trim().slice(0, 120) : null,
      })));
    }

    // A photo is public only if everyone recorded for the entry said yes
    const everyoneAgreed = consents.length ? consents.every((c) => c.consent_given) : noPeople;
    for (const dataUrl of photos) {
      const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(String(dataUrl));
      if (!m) continue;
      const buf = Buffer.from(m[2], 'base64');
      if (buf.length > 1.5 * 1024 * 1024) continue; // phone should have compressed it
      await trx('entry_photos').insert({ entry_id: id, mime_type: m[1], data: buf, is_public: everyoneAgreed });
    }
    return id;
  });

  res.status(201).json({ ok: true, entry_id: entryId });
}));

module.exports = router;

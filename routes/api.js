// JSON API used by the field app (and the public map)
const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db/knex');
const totp = require('../lib/totp');

const router = express.Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ENTRY_TYPES = ['visit', 'people_served', 'business_metrics', 'story'];

// Round to 2 decimals (~1 km) so exact homes are never stored or shown
const roundCoord = (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Math.round(Number(v) * 100) / 100);
const intOrNull = (v) => (v === null || v === undefined || v === '' ? null : Math.max(0, parseInt(v, 10) || 0));
const numOrNull = (v) => (v === null || v === undefined || v === '' ? null : Math.max(0, Number(v) || 0));
// A DATE column comes back as local midnight: read its local parts so it never shifts a day
const pad = (n) => String(n).padStart(2, '0');
const dateOnly = (d) => (d instanceof Date ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : String(d || '').slice(0, 10));
const MAX_PHOTOS = 6;
const MAX_AUDIO = 6;

// ---------- Who is sending? ----------
// Each field officer signed in on a phone gets their own token (X-Field-Token header).
// Several officers can share one phone, and every report is credited to the person
// who recorded it, even if someone else is using the phone when it finally sends.
// Without a token (older app versions, the browser) the normal login session is used.
const hashToken = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
async function fieldAuth(req, res, next) {
  const token = req.get('X-Field-Token');
  if (!token || req.path === '/login') return next();
  const row = await db('field_tokens as t')
    .join('users as u', 'u.user_id', 't.user_id')
    .where({ 't.token_hash': hashToken(token), 'u.is_active': true })
    .whereNull('t.revoked_at')
    .select('t.token_id', 't.last_used_at', 'u.user_id', 'u.full_name', 'u.role', 'u.mfa_enabled')
    .first();
  // A token that doesn't work never falls back to the session: that would credit the wrong person
  if (!row) return res.status(401).json({ error: 'Please log in again on this phone.', tokenInvalid: true });
  req.fieldUser = { id: row.user_id, name: row.full_name, role: row.role, mfa: Boolean(row.mfa_enabled) };
  if (!row.last_used_at || Date.now() - new Date(row.last_used_at).getTime() > 60 * 60 * 1000) {
    db('field_tokens').where('token_id', row.token_id).update({ last_used_at: db.fn.now() }).catch(() => {});
  }
  next();
}
const who = (req) => req.fieldUser || (req.session && req.session.user) || null;
const requireLogin = (req, res, next) => (who(req) ? next() : res.status(401).json({ error: 'Please log in.' }));
async function newFieldToken(userId, req) {
  const token = crypto.randomBytes(32).toString('base64url');
  try {
    await db('field_tokens').insert({ user_id: userId, token_hash: hashToken(token), device_label: String(req.get('user-agent') || '').slice(0, 120) });
    return token;
  } catch (err) {
    return null; // database not updated yet (npm run db:migrate): the app falls back to the session
  }
}

// The values a field officer can change after sending, in the shape the phone uses
const EDITABLE = ['entry_date', 'people_served', 'employees', 'hours_worked', 'monthly_revenue', 'graduate_started_business', 'note'];
function editableValues(b) {
  return {
    entry_date: b.entry_date,
    people_served: intOrNull(b.people_served),
    employees: intOrNull(b.employees),
    hours_worked: intOrNull(b.hours_worked),
    monthly_revenue: numOrNull(b.monthly_revenue),
    graduate_started_business: Boolean(b.graduate_started_business),
    note: String(b.note || '').slice(0, 2000) || null,
  };
}
function serverValues(e) {
  return {
    entry_date: dateOnly(e.entry_date),
    people_served: e.people_served,
    employees: e.employees,
    hours_worked: e.hours_worked,
    monthly_revenue: e.monthly_revenue == null ? null : Number(e.monthly_revenue),
    graduate_started_business: Boolean(e.graduate_started_business),
    note: e.note,
  };
}
const sameValues = (a, b) => EDITABLE.every((k) => String(a[k] ?? '') === String(b[k] ?? ''));

// A photo is public only if everyone recorded for the entry said yes.
// No people recorded = the phone confirmed the photos show no people.
async function photosArePublic(trx, entryId) {
  const consents = await trx('consents').where('entry_id', entryId);
  return consents.length ? consents.every((c) => c.consent_given && !c.withdrawn_at) : true;
}
// Voice clips: small Opus/AAC files recorded on the phone (about 2 KB per second)
const AUDIO_TYPES = ['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/aac', 'audio/mpeg'];
function decodeAudio(dataUrl) {
  const m = /^data:(audio\/[a-z0-9.+-]+)(?:;[^,;]*?=[^,;]*)*;base64,(.+)$/i.exec(String(dataUrl));
  if (!m || !AUDIO_TYPES.includes(m[1].toLowerCase())) return null;
  const buf = Buffer.from(m[2], 'base64');
  if (!buf.length || buf.length > 1.5 * 1024 * 1024) return null;
  return { mime: m[1].toLowerCase(), buf };
}
function decodePhoto(dataUrl) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(String(dataUrl));
  if (!m) return null;
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 1.5 * 1024 * 1024) return null; // phone should have compressed it
  return { mime: m[1], buf };
}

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
router.use('/field', wrap(fieldAuth));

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
  // A token for this officer on this phone (see fieldAuth). Older app versions just ignore it.
  const token = await newFieldToken(user.user_id, req);
  res.json({ user: req.session.user, token });
}));

router.get('/field/me', (req, res) => {
  if (!who(req)) return res.status(401).json({ error: 'Please log in.' });
  res.json({ user: who(req) });
});

// An officer removes themselves from a phone: that phone's token stops working
router.post('/field/logout', wrap(async (req, res) => {
  const token = req.get('X-Field-Token');
  if (token) await db('field_tokens').where('token_hash', hashToken(token)).whereNull('revoked_at').update({ revoked_at: db.fn.now() });
  res.json({ ok: true });
}));

// Projects and businesses for the dropdown (the phone caches this for offline use)
router.get('/field/projects', requireLogin, wrap(async (req, res) => {
  const projects = await db('projects as p')
    .join('pillars as pl', 'pl.pillar_id', 'p.pillar_id')
    .where('p.is_active', true)
    .select('p.project_id as id', 'p.name', 'p.category', 'p.project_type as type', 'p.village', 'p.province', 'pl.name as pillar')
    .orderBy(['p.project_type', 'p.name']);
  res.json(projects);
}));

// The current user's recent entries, their review status and their values,
// so the phone can show them and the field officer can fix one.
router.get('/field/my-entries', requireLogin, wrap(async (req, res) => {
  const rows = await db('field_entries as e')
    .join('projects as p', 'p.project_id', 'e.project_id')
    .where('e.recorded_by', who(req).id)
    .select('e.client_uuid', 'e.project_id', 'e.entry_type', 'e.entry_date', 'e.review_status', 'e.review_comment',
      'e.people_served', 'e.employees', 'e.hours_worked', 'e.monthly_revenue', 'e.graduate_started_business',
      'e.note', 'e.version', 'e.photo_count', 'p.name as project')
    .select(db.raw('(SELECT COUNT(*)::int FROM entry_photos ph WHERE ph.entry_id = e.entry_id) AS photos_received'))
    .orderBy('e.created_at', 'desc')
    .limit(30);
  res.json(rows.map((r) => ({ ...r, entry_date: dateOnly(r.entry_date) })));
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

  // Photos come either inside the entry (older phones) or one by one afterwards
  // (POST /field/entries/:uuid/photos), so a dropped connection never restarts them all.
  const photos = Array.isArray(b.photos) ? b.photos.slice(0, MAX_PHOTOS) : [];
  const photoCount = photos.length || Math.min(MAX_PHOTOS, Math.max(0, parseInt(b.photo_count, 10) || 0));
  const audioCount = Math.min(MAX_AUDIO, Math.max(0, parseInt(b.audio_count, 10) || 0));
  const consents = (Array.isArray(b.consents) ? b.consents : [])
    .filter((c) => c && String(c.person_name || '').trim());

const noPeople = b.photos_without_people === true;
  if (((photoCount && !noPeople) || b.entry_type === 'story') && consents.length === 0) {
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
  if (existing) {
    const got = await db('entry_photos').where('entry_id', existing.entry_id).whereNotNull('client_photo_id').pluck('client_photo_id');
    const gotAudio = audioCount ? await db('entry_audio').where('entry_id', existing.entry_id).pluck('client_audio_id') : [];
    return res.json({ ok: true, entry_id: existing.entry_id, version: existing.version, photos_received: got, audio_received: gotAudio, duplicate: true });
  }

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
      recorded_by: who(req).id,
      photo_count: photoCount,
      ...(audioCount ? { audio_count: audioCount } : {}),
      updated_by: who(req).id,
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
      const photo = decodePhoto(dataUrl);
      if (photo) await trx('entry_photos').insert({ entry_id: id, mime_type: photo.mime, data: photo.buf, is_public: everyoneAgreed });
    }
    return id;
  });

  res.status(201).json({ ok: true, entry_id: entryId, version: 1, photos_received: [], audio_received: [] });
}));

// ---------- Receive ONE voice clip for an entry ----------
// A voice note, or a person saying YES to sharing their photo or story.
// Sent after the photos, one at a time, the same resumable way.
router.post('/field/entries/:uuid/audio', requireLogin, wrap(async (req, res) => {
  const b = req.body || {};
  if (!UUID_RE.test(req.params.uuid) || !UUID_RE.test(b.client_audio_id || '')) {
    return res.status(400).json({ errors: ['Missing voice id.'] });
  }
  const entry = await db('field_entries').where({ client_uuid: req.params.uuid }).first();
  if (!entry) return res.status(404).json({ errors: ['Send the report before its voice notes.'] });
  if (entry.recorded_by !== who(req).id) return res.status(403).json({ errors: ['This is not your report.'] });

  const already = await db('entry_audio').where({ client_audio_id: b.client_audio_id }).first();
  if (already) return res.json({ ok: true, audio_id: already.audio_id, duplicate: true });

  const clip = decodeAudio(b.data);
  if (!clip) return res.status(400).json({ errors: ['That voice note could not be read. Record it again.'] });
  const kind = b.kind === 'consent' ? 'consent' : 'note';

  const audioId = await db.transaction(async (trx) => {
    const [{ n }] = await trx('entry_audio').where('entry_id', entry.entry_id).count({ n: '*' });
    if (Number(n) >= Math.max(entry.audio_count || 0, 1) || Number(n) >= MAX_AUDIO) return null;
    const [row] = await trx('entry_audio').insert({
      entry_id: entry.entry_id,
      client_audio_id: b.client_audio_id,
      kind,
      person_name: kind === 'consent' ? String(b.person_name || '').trim().slice(0, 120) || null : null,
      seconds: Math.min(600, Math.max(0, parseInt(b.seconds, 10) || 0)) || null,
      mime_type: clip.mime,
      data: clip.buf,
    }).returning('audio_id');
    return row.audio_id || row;
  });
  if (!audioId) return res.status(400).json({ errors: ['This report already has all its voice notes.'] });
  res.status(201).json({ ok: true, audio_id: audioId });
}));

// ---------- Receive ONE photo for an entry ----------
// The phone sends each photo on its own after the entry. If the signal drops,
// it carries on from the next photo. Sending the same photo twice saves it once.
router.post('/field/entries/:uuid/photos', requireLogin, wrap(async (req, res) => {
  const b = req.body || {};
  if (!UUID_RE.test(req.params.uuid) || !UUID_RE.test(b.client_photo_id || '')) {
    return res.status(400).json({ errors: ['Missing photo id.'] });
  }
  const entry = await db('field_entries').where({ client_uuid: req.params.uuid }).first();
  if (!entry) return res.status(404).json({ errors: ['Send the report before its photos.'] });
  if (entry.recorded_by !== who(req).id) return res.status(403).json({ errors: ['This is not your report.'] });

  const already = await db('entry_photos').where({ client_photo_id: b.client_photo_id }).first();
  if (already) return res.json({ ok: true, photo_id: already.photo_id, duplicate: true });

  const photo = decodePhoto(b.data);
  if (!photo) return res.status(400).json({ errors: ['That photo could not be read. Take it again.'] });

  const photoId = await db.transaction(async (trx) => {
    const [{ n }] = await trx('entry_photos').where('entry_id', entry.entry_id).count({ n: '*' });
    if (Number(n) >= Math.max(entry.photo_count, 1) || Number(n) >= MAX_PHOTOS) return null;
    const [row] = await trx('entry_photos').insert({
      entry_id: entry.entry_id,
      client_photo_id: b.client_photo_id,
      mime_type: photo.mime,
      data: photo.buf,
      is_public: await photosArePublic(trx, entry.entry_id),
    }).returning('photo_id');
    return row.photo_id ?? row;
  });
  if (!photoId) return res.status(400).json({ errors: ['This report already has all its photos.'] });
  res.status(201).json({ ok: true, photo_id: photoId });
}));

// ---------- Field officer fixes a report they already sent ----------
// base_version = the version the phone started from. If the office changed the
// entry since then, nothing is saved and the phone gets both versions (409),
// so the field officer can pick one ("Keep mine" resends with the newer version).
router.put('/field/entries/:uuid', requireLogin, wrap(async (req, res) => {
  const b = req.body || {};
  const entry = await db('field_entries').where({ client_uuid: req.params.uuid }).first();
  if (!entry) return res.status(404).json({ errors: ['That report is not on the server.'] });
  if (entry.recorded_by !== who(req).id) return res.status(403).json({ errors: ['This is not your report.'] });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.entry_date || '')) return res.status(400).json({ errors: ['Date is missing.'] });

  const mine = editableValues(b);
  const current = serverValues(entry);
  const baseVersion = parseInt(b.base_version, 10) || 0;

  // Same change arriving twice (the first reply was lost): already saved
  if (sameValues(mine, current)) return res.json({ ok: true, version: entry.version, unchanged: true });

  if (baseVersion !== entry.version) {
    const by = entry.updated_by ? await db('users').where('user_id', entry.updated_by).first() : null;
    return res.status(409).json({
      conflict: true,
      server: { ...current, version: entry.version, review_status: entry.review_status, updated_at: entry.updated_at, updated_by: by ? by.full_name : null },
    });
  }

  const [row] = await db('field_entries').where({ entry_id: entry.entry_id, version: entry.version })
    .update({ ...mine, version: entry.version + 1, review_status: 'pending', updated_by: who(req).id, updated_at: db.fn.now() })
    .returning('version');
  if (!row) return res.status(409).json({ conflict: true, retry: true }); // changed in the same instant: phone asks again
  res.json({ ok: true, version: row.version ?? row });
}));

module.exports = router;
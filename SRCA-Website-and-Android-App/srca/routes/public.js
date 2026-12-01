// Public website pages + login
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db/knex');
const { getResults, getBusinesses } = require('../lib/results');
const totp = require('../lib/totp');

const router = express.Router();
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const INQUIRY_TYPES = {
  donor: 'Individual donor', funder: 'Foundation or funder', university: 'University',
  business: 'Business or NGO', volunteer: 'Volunteer or mentor', other: 'Other',
};

router.get('/', wrap(async (req, res) => {
  const [results, businesses] = await Promise.all([getResults(), getBusinesses()]);
  res.render('home', { title: 'Home', results, businesses: businesses.slice(0, 3) });
}));

router.get('/about', (req, res) => res.render('about', { title: 'About us' }));

router.get('/our-work', wrap(async (req, res) => {
  const [pillars, results] = await Promise.all([db('pillars').orderBy('pillar_id'), getResults()]);
  res.render('our-work', { title: 'Our work', pillars, results });
}));

router.get('/impact-map', (req, res) => res.render('impact-map', { title: 'Impact map' }));

router.get('/businesses', wrap(async (req, res) => {
  const [businesses, results] = await Promise.all([getBusinesses(), getResults()]);
  res.render('businesses', { title: 'Our businesses', businesses, results });
}));

router.get('/accountability', (req, res) => res.render('accountability', { title: 'Accountability' }));
router.get('/privacy', (req, res) => res.render('privacy', { title: 'Privacy policy' }));

// Cookie: remember that the visitor closed the privacy notice (1 year)
router.post('/privacy-ok', (req, res) => {
  res.cookie('srca_privacy_ok', '1', { maxAge: 365 * 24 * 3600 * 1000, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });
  res.redirect(req.get('referer') || '/');
});

// ---------- Contact / inquiry form ----------
router.get('/contact', wrap(async (req, res) => {
  const pillars = await db('pillars').orderBy('pillar_id');
  const type = INQUIRY_TYPES[req.query.type] ? req.query.type : '';
  res.render('contact', { title: 'Contact us', pillars, types: INQUIRY_TYPES, values: { inquiry_type: type }, errors: [], sent: req.query.sent === '1' });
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
  if (!String(v.country || '').trim()) errors.push('Enter your country or state.');
  if (!String(v.message || '').trim()) errors.push('Write a short message.');
  if (!v.consent_to_contact) errors.push('Please agree to be contacted so we can reply.');
  if (tooMany(req.ip)) errors.push('Too many messages from your connection. Please try again later.');

  if (errors.length) {
    const pillars = await db('pillars').orderBy('pillar_id');
    return res.status(400).render('contact', { title: 'Contact us', pillars, types: INQUIRY_TYPES, values: v, errors, sent: false });
  }

  await db.transaction(async (trx) => {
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
    }).returning('inquiry_id');
    const id = row.inquiry_id ?? row;
    const pillarIds = [].concat(v.pillars || []).map((x) => parseInt(x, 10)).filter(Boolean);
    if (pillarIds.length) await trx('inquiry_pillars').insert(pillarIds.map((p) => ({ inquiry_id: id, pillar_id: p })));
  });
  res.redirect('/contact?sent=1');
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
router.get('/login', (req, res) => res.render('login', { title: 'Staff login', error: null, next: req.query.next || '/admin' }));

router.post('/login', wrap(async (req, res, nextFn) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const user = await db('users').where({ email, is_active: true }).first();
  const next = /^\/[^/]/.test(req.body.next || '') ? req.body.next : '/admin';
  if (!user || !(await bcrypt.compare(String(req.body.password || ''), user.password_hash))) {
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
    return res.status(401).render('login-mfa', { title: 'Enter your code', error: "That code didn't work. Use the newest code in your authenticator app." });
  }
  delete req.session.pendingMfa;
  req.session.user = { id: user.user_id, name: user.full_name, role: user.role, mfa: true };
  res.redirect(pending.next);
}));

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/'));
});

module.exports = router;

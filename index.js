// ============================================================
// Solomon Rise & Care Association (SRCA)
// Public website + admin site + offline field app API
// Stack: Node.js, Express, EJS, Knex, PostgreSQL
// Start locally: npm install, copy .env.example to .env, npm start
// ============================================================
require('dotenv').config();
const path = require('path');
const express = require('express');
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const bcrypt = require('bcryptjs');

const db = require('./db/knex');
const { connectionSettings } = require('./db/knex');

const app = express();
const isProd = process.env.NODE_ENV === 'production';
const ADMIN_SESSION_MAX_AGE = 1000 * 60 * 30; // 30 minutes of inactivity
// Preview mode (npm run preview): sample data, no database needed
const PREVIEW = process.argv.includes('--preview') || process.env.PREVIEW_MODE === 'true';
// lib/site-data.js reads this to serve sample data instead of querying the database
if (PREVIEW) process.env.SRCA_PREVIEW = '1';

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// AWS load balancers forward the original protocol in X-Forwarded-Proto.
// "trust proxy" lets secure cookies, the HTTPS redirect and req.ip work behind it.
// Behind CloudFront + the EB load balancer there are 2 proxies, so set TRUST_PROXY_HOPS=2.
app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS) || 1);

// Public address of the site, e.g. https://d1234abcd.cloudfront.net (no trailing slash).
const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/+$/, '');
app.locals.publicUrl = PUBLIC_URL;

// CloudFront talks to the server over plain HTTP, so the load balancer says "http".
// CloudFront adds CloudFront-Forwarded-Proto with what the visitor really used.
app.use((req, res, next) => {
  const cf = req.get('cloudfront-forwarded-proto');
  if (cf === 'https' || cf === 'http') {
    req.headers['x-forwarded-proto'] = cf;
  }
  next();
});

// Send any plain-HTTP visitor to HTTPS once the site is live on AWS.
app.use((req, res, next) => {
  if (!isProd || req.path === '/health') return next();
  // Plain HTTP (including someone opening the raw Elastic Beanstalk address):
  // send them to the public HTTPS address.
  if (req.get('x-forwarded-proto') === 'http') {
    const base = PUBLIC_URL || `https://${req.get('host')}`;
    return res.redirect(301, base + req.originalUrl);
  }
  next();
});

// Basic security headers (no extra package needed)
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('X-Frame-Options', 'DENY');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (isProd) res.set('Strict-Transport-Security', 'max-age=31536000');
  next();
});

// Health check for the AWS load balancer (does not touch the database)
app.get('/health', (req, res) => res.json({ ok: true }));

// The field app's service worker must never be cached, so updates reach phones
app.get('/field/sw.js', (req, res) => {
  res.set('Cache-Control', 'no-cache');
  res.sendFile(path.join(__dirname, 'public', 'field', 'sw.js'));
});
// Static files: cache for a week to save data in the Solomon Islands
app.use(express.static(path.join(__dirname, 'public'), {
  maxAge: '7d',
  setHeaders(res, filePath) {
    // Field app files are cached by its service worker instead, so updates arrive quickly
    if (filePath.includes(`${path.sep}field${path.sep}`)) res.set('Cache-Control', 'no-cache');
  },
}));

app.use(express.urlencoded({ extended: false, limit: '100kb' }));
// Field app uploads compressed photos as base64, so allow a bigger JSON body
app.use(express.json({ limit: '6mb' }));

// Login sessions are stored in Postgres (table "session"), which keeps
// people logged in even when AWS runs several servers behind a load balancer.
app.use(session({
  // In preview mode sessions live in memory; otherwise in Postgres
  store: PREVIEW ? undefined : new PgSession({ conObject: connectionSettings(), tableName: 'session' }),
  name: 'srca.sid',
  secret: process.env.SESSION_SECRET || 'dev-only-secret-change-me',
  resave: false,
  saveUninitialized: false,
  rolling: true,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,                      // cookies only over HTTPS in production
    maxAge: 1000 * 60 * 60 * 24 * 30,    // 30 days, so field staff stay logged in offline
  },
}));

// Admin-site roles use a shorter inactivity timeout. Field staff keep the
// longer session needed by the offline field app.
app.use((req, res, next) => {
  const user = req.session.user;
  if (user && ['admin', 'editor', 'viewer'].includes(user.role)) {
    req.session.cookie.maxAge = ADMIN_SESSION_MAX_AGE;
  }
  next();
});

// Values every page can use
app.use((req, res, next) => {
  res.locals.user = req.session.user || null;
  res.locals.path = req.path;
  res.locals.mapsKey = process.env.GOOGLE_MAPS_API_KEY || '';
  // Simple cookie (IS 403): remembers that the visitor closed the privacy notice
  res.locals.privacyOk = /(?:^|;\s*)srca_privacy_ok=1/.test(req.headers.cookie || '');
  res.locals.preview = PREVIEW;
  res.locals.flash = req.session.flash || null;
  delete req.session.flash;
  next();
});

// Changes on every deploy/restart, so browsers fetch the newest CSS and JS instead of an old saved copy.
app.locals.assetVersion = Date.now().toString(36);

// Language: English, or draft Pijin for the public pages (lib/pijin.js).
// Uses the same srca_lang cookie as the field app, so one choice covers both.
const pijin = require('./lib/pijin');
app.get('/lang/:l', (req, res) => {
  const l = req.params.l === 'pjn' ? 'pjn' : 'en';
  res.cookie('srca_lang', l, { maxAge: 365 * 24 * 3600 * 1000, sameSite: 'lax', secure: isProd });
  const back = String(req.query.next || '');
  res.redirect(303, /^\/(?![/\\])/.test(back) ? back : '/');
});
app.use((req, res, next) => {
  const lang = pijin.langOf(req);
  res.locals.lang = lang;
  res.locals.currentUrl = req.originalUrl;
  if (lang !== 'pjn' || req.path.startsWith('/admin') || req.path.startsWith('/api')) return next();
  const render = res.render.bind(res);
  res.render = (view, opts, cb) => {
    if (typeof opts === 'function') { cb = opts; opts = {}; }
    const options = { ...(opts || {}), englishOnly: !pijin.TRANSLATED_VIEWS.has(view) };
    render(view, options, (err, html) => {
      if (err) return cb ? cb(err) : req.next(err);
      const out = pijin.translate(html);
      return cb ? cb(null, out) : res.send(out);
    });
  };
  next();
});

// Audit log: records every admin change, CSV export and field sync (lib/audit.js)
if (!PREVIEW) app.use(require('./lib/audit').trail());

if (PREVIEW) app.use('/', require('./routes/preview'));
app.use('/', require('./routes/public'));
app.use('/api', require('./routes/api'));
app.use('/admin', require('./routes/admin'));
// University board reviews, public-site content and the audit log viewer.
// Kept in its own file so it doesn't collide with changes to routes/admin.js.
app.use('/admin', require('./routes/admin-extra'));

app.use((req, res) => res.status(404).render('error', { title: 'Page not found', message: "We couldn't find that page." }));

// Friendly error page. If the database isn't reachable yet, say so clearly.
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  console.error(err);
  const dbDown = ['ECONNREFUSED', '28P01', '3D000', 'ENOTFOUND', '42P01'].includes(err.code);
  const message = dbDown
    ? 'The website could not reach its database. Check the DB_* settings in .env and that db/schema.sql has been run in pgAdmin.'
    : 'Something went wrong. Please try again.';
  if (req.path.startsWith('/api/')) return res.status(500).json({ error: message });
  res.status(500).render('error', { title: 'Something went wrong', message });
});

// Create the first admin from .env if there are no admin accounts yet
async function ensureAdmin() {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) return;
  const existing = await db('users').where({ role: 'admin' }).first();
  if (existing) return;
  await db('users').insert({
    full_name: process.env.ADMIN_NAME || 'Solomon Rise & Care Admin',
    email,
    password_hash: await bcrypt.hash(password, 12),
    role: 'admin',
  });
  console.log(`Created first admin account: ${email}`);
}

const port = process.env.PORT || 3000;
app.listen(port, async () => {
  console.log(`Solomon Rise & Care site running at http://localhost:${port}`);
  if (PREVIEW) {
    console.log('PREVIEW MODE: sample data, no database. Any email/password logs in.');
    return;
  }
  try {
    await ensureAdmin();
  } catch (err) {
    console.warn('Database not ready yet:', err.message);
    console.warn('Run "npm run db:check" for help connecting to Postgres.');
  }
  // AI transcripts of voice notes, made on this server (TRANSCRIBE_AUDIO=true to turn on)
  const transcribe = require('./lib/transcribe');
  transcribe.start(db);
  // Photo checks: fingerprint, dark/blurry, and (PHOTO_PRIVACY_CHECK=true) people the officer didn't mention
  const triage = require('./lib/triage');
  triage.start(db);
  // Staff alerts about inquiries (Amazon SES), sent from the email_outbox table
  const mailer = require('./lib/mailer');
  mailer.start(db);
  const photoCheck = require('./lib/photo-check');
  photoCheck.start(db);
  if (photoCheck.status().peopleCheck) console.log(`Photo privacy check on (${photoCheck.status().model}).`);
  if (transcribe.status().enabled) console.log(`Voice transcripts on (${transcribe.status().model}).`);
  const mail = mailer.status();
  console.log(mail.mode === 'ses' ? `Email on (from ${mail.from}).` : mail.mode === 'fake' ? 'Email in test mode (nothing is really sent).' : 'Email off (set MAIL_FROM to send staff alerts).');
  console.log(triage.status().aiEnabled ? `Inquiry triage on (rules + ${triage.status().model}).` : 'Inquiry triage on (rules only).');
});

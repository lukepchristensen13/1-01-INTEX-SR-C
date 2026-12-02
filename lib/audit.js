// Audit log: records who changed or exported what (client security requirement).
//
// Two ways things get logged:
//  1. trail(): middleware in index.js that logs, automatically, every change made
//     in the admin site (any POST under /admin), every CSV export, and every
//     field-app sync. New admin pages are covered without extra code.
//  2. log(): called directly for events the middleware can't see, like logins.
//
// Passwords, MFA codes, secrets and photo data are NEVER written to the log.
const db = require('../db/knex');

// Only these form fields are copied into the log's "details" column
const SAFE_FIELDS = [
  'status', 'role', 'is_active', 'review_status', 'review_comment', 'owner_user_id',
  'inquiry_type', 'full_name', 'email', 'name', 'title', 'category', 'pillar_id',
  'project_type', 'decision', 'amount_usd', 'fiscal_year', 'doc_type', 'is_published',
  'reset_mfa', 'entry_type', 'project_id', 'client_uuid', 'table', 'base_version', 'photo_count',
];

function safeDetails(body) {
  if (!body || typeof body !== 'object') return null;
  const out = {};
  for (const k of SAFE_FIELDS) {
    if (body[k] !== undefined && body[k] !== '') out[k] = String(body[k]).slice(0, 200);
  }
  return Object.keys(out).length ? out : null;
}

// Turn a request into a short readable action, e.g. "export", "delete", "update"
function actionFor(p) {
  if (/\.csv$|\/export/.test(p)) return 'export';
  if (p.startsWith('/api/field/entries')) return 'field_sync';
  if (/\/delete$/.test(p)) return 'delete';
  if (/\/edit$/.test(p)) return 'update';
  if (/\/withdraw$/.test(p)) return 'consent_withdrawn';
  if (/\/review$/.test(p)) return 'review';
  if (/\/release$/.test(p)) return 'funds_released';
  if (/\/decide$/.test(p)) return 'application_decided';
  if (/\/score$/.test(p)) return 'application_scored';
  if (/\/mfa$/.test(p)) return 'mfa_change';
  return /\/\d+$/.test(p) ? 'update' : 'create';
}

// Never let a logging problem break the page the person is using
async function log(req, { action, userId, label, details, status }) {
  try {
    // Field app: the officer whose phone token sent this (see routes/api.js), else the logged-in user
    const u = req.fieldUser || (req.session && req.session.user);
    await db('audit_log').insert({
      user_id: userId !== undefined ? userId : (u ? u.id : null),
      user_label: (label || (u ? u.name : null) || null),
      action: String(action).slice(0, 60),
      method: req.method,
      path: req.originalUrl.split('?')[0].slice(0, 300),
      details: details ? JSON.stringify(details) : null,
      status_code: status || null,
      ip: String(req.ip || '').slice(0, 64),
    });
  } catch (err) {
    console.warn('Audit log write failed:', err.message);
  }
}

// Middleware: watch the requests that change data or export it
function trail() {
  return (req, res, next) => {
    const url = req.originalUrl.split('?')[0];
    const isAdminChange = url.startsWith('/admin') && req.method === 'POST';
    const isExport = req.method === 'GET' && url.startsWith('/admin') && /\.csv$|\/export/.test(url);
    // POST = new report or photo, PUT = a fix sent from the phone
    const isFieldSync = (req.method === 'POST' || req.method === 'PUT') && url.startsWith('/api/field/entries');
    if (!isAdminChange && !isExport && !isFieldSync) return next();

    const details = safeDetails(req.body);
    // Log after the response so we know whether it worked (status code)
    res.on('finish', () => {
      // Exports also record which filters were used, so we know what data left the system
      const filters = isExport && Object.keys(req.query || {}).length ? { filters: JSON.stringify(req.query).slice(0, 200) } : {};
      log(req, {
        action: actionFor(url),
        details: details || Object.keys(filters).length ? { ...(details || {}), ...filters } : null,
        status: res.statusCode,
      });
    });
    next();
  };
}

module.exports = { log, trail, safeDetails, actionFor };

// Email alerts to SRCA staff (no automatic emails to the public: out of scope in our MoSCoW plan).
//
//   New inquiry alert  -> STAFF_ALERT_EMAIL (the team inbox), for every new inquiry
//   Owner alert        -> the staff member an inquiry is assigned to (unless they assigned it themselves)
//
// How it works
//  - Nothing is sent while a visitor waits. Each email is first saved in the email_outbox table.
//  - A background worker sends waiting emails through Amazon SES every 30 seconds, retrying a few
//    times (with growing gaps) if SES is down. Staff can see each email's status on the inquiry.
//  - Staff reply to people themselves, from their own email.
//
// Settings (Elastic Beanstalk environment properties):
//   MAIL_FROM          e.g.  SRCA Website <alerts@srcasolomons.org>   (must be a verified SES identity)
//   STAFF_ALERT_EMAIL  who hears about every new inquiry (comma-separated)
//   SES_REGION         default us-east-2 (same region as the website)
//   PUBLIC_URL         used for links, e.g. https://srcasolomons.org
// No MAIL_FROM (e.g. on a laptop): emails are recorded as "skipped" and printed to the console.
// EMAIL_TRANSPORT=fake is for automated tests (marks emails sent without sending).
// The server signs in to SES with its own AWS role, so no email password is stored anywhere.

const TYPE_LABELS = {
  donor: 'Individual donor', funder: 'Foundation or funder', university: 'University',
  business: 'Business or NGO', volunteer: 'Volunteer or mentor', other: 'Other',
};
const MAX_TRIES = 5;

const site = () => (process.env.PUBLIC_URL || 'https://srcasolomons.org').replace(/\/+$/, '');
const mode = () => {
  if (process.env.EMAIL_TRANSPORT === 'fake') return 'fake';
  if (process.env.MAIL_FROM && process.env.EMAIL_ENABLED !== 'false') return 'ses';
  return 'off';
};

// "Hi Mary" – only a plain first name, never anything a spammer could put in the name box
function firstName(full) {
  const word = String(full || '').trim().split(/\s+/)[0] || '';
  return /^[\p{L}'-]{1,30}$/u.test(word) ? word : 'there';
}
const excerpt = (s, n) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

// ---------- What each email says ----------
function newInquiryAlert(inq) {
  return {
    subject: `New inquiry: ${TYPE_LABELS[inq.inquiry_type] || inq.inquiry_type} from ${excerpt(inq.full_name, 60)}`,
    body: `A new inquiry arrived on the Solomon Rise & Care website.

Type: ${TYPE_LABELS[inq.inquiry_type] || inq.inquiry_type}
Name: ${inq.full_name}
Organization: ${inq.organization || '(none given)'}
Country / state: ${inq.country}

Message (first 300 characters):
${excerpt(inq.message, 300)}

Open it, see the AI triage suggestions and assign an owner:
${site()}/admin/inquiries?selected=${inq.inquiry_id}
`,
  };
}

function assignedAlert(inq, owner, assignedBy) {
  return {
    subject: `You've been assigned an inquiry from ${excerpt(inq.full_name, 60)}`,
    body: `Hi ${firstName(owner.full_name)},

${assignedBy ? `${assignedBy} assigned` : 'You were assigned'} this inquiry to you on the Solomon Rise & Care admin site.

Type: ${TYPE_LABELS[inq.inquiry_type] || inq.inquiry_type}
Name: ${inq.full_name}
Organization: ${inq.organization || '(none given)'}
Received: ${new Date(inq.created_at).toDateString()}

Message (first 300 characters):
${excerpt(inq.message, 300)}

Please reply within 5 business days. Open the record:
${site()}/admin/inquiries?selected=${inq.inquiry_id}
`,
  };
}

// ---------- Queueing (called by the routes) ----------
let tableReady = false;
async function ready(db) {
  if (!tableReady) tableReady = await db.schema.hasTable('email_outbox');
  return tableReady;
}

async function queue(db, rows) {
  if (!rows.length || !(await ready(db))) return;
  await db('email_outbox').insert(rows);
}

// New inquiry from the public form: alert the team inbox
async function inquiryReceived(db, inquiryId) {
  const inq = await db('inquiries').where('inquiry_id', inquiryId).first();
  if (!inq) return;
  const rows = [];
  const team = String(process.env.STAFF_ALERT_EMAIL || '').split(',').map((s) => s.trim()).filter((s) => /^\S+@\S+\.\S+$/.test(s));
  const alert = newInquiryAlert(inq);
  for (const to of team) rows.push({ inquiry_id: inquiryId, kind: 'new_inquiry', to_email: to, subject: alert.subject, body_text: alert.body });
  await queue(db, rows);
  kick();
}

// Owner changed on the admin site: tell the new owner (unless they assigned it to themselves)
async function inquiryAssigned(db, inquiryId, ownerId, byUser) {
  if (!ownerId || (byUser && byUser.id === ownerId)) return;
  const [inq, owner] = await Promise.all([
    db('inquiries').where('inquiry_id', inquiryId).first(),
    db('users').where('user_id', ownerId).first('full_name', 'email'),
  ]);
  if (!inq || !owner || !owner.email) return;
  const m = assignedAlert(inq, owner, byUser && byUser.name);
  await queue(db, [{ inquiry_id: inquiryId, kind: 'assigned', to_email: owner.email, subject: m.subject, body_text: m.body }]);
  kick();
}

// ---------- Sending ----------
let ses = null;
async function deliver(email) {
  if (mode() === 'fake') return `fake-${email.email_id}`;
  if (!ses) {
    const { SESv2Client } = require('@aws-sdk/client-sesv2');
    ses = new SESv2Client({ region: process.env.SES_REGION || 'us-east-2' });
  }
  const { SendEmailCommand } = require('@aws-sdk/client-sesv2');
  const out = await ses.send(new SendEmailCommand({
    FromEmailAddress: process.env.MAIL_FROM,
    Destination: { ToAddresses: [email.to_email] },
    Content: { Simple: { Subject: { Data: email.subject, Charset: 'UTF-8' }, Body: { Text: { Data: email.body_text, Charset: 'UTF-8' } } } },
  }));
  return out.MessageId || null;
}

let db = null;
let busy = false;
let again = false;
async function sendWaiting() {
  if (!db || busy) { again = true; return; }
  busy = true;
  try {
    if (!(await ready(db))) return;
    // Claim up to 10 emails (safe with 2 servers). Retries wait longer each time (1, 4, 9, 16 minutes).
    const claimed = await db.raw(`
      UPDATE email_outbox SET tries = tries + 1
      WHERE email_id IN (
        SELECT email_id FROM email_outbox
        WHERE status = 'pending' AND tries < ?
          AND created_at < now() - (interval '1 minute' * tries * tries)
        ORDER BY email_id LIMIT 10 FOR UPDATE SKIP LOCKED)
      RETURNING *`, [MAX_TRIES]);
    for (const e of claimed.rows) {
      if (mode() === 'off') {
        console.log(`Email not sent (no MAIL_FROM set): "${e.subject}" to ${e.to_email}`);
        await db('email_outbox').where('email_id', e.email_id).update({ status: 'skipped', last_error: 'Email is turned off on this server (no MAIL_FROM).' });
        continue;
      }
      try {
        const id = await deliver(e);
        await db('email_outbox').where('email_id', e.email_id).update({ status: 'sent', sent_at: db.fn.now(), message_id: id, last_error: null });
      } catch (err) {
        const msg = String(err.message || err).slice(0, 300);
        await db('email_outbox').where('email_id', e.email_id).update({ status: e.tries >= MAX_TRIES ? 'failed' : 'pending', last_error: msg });
        console.error(`Email to ${e.to_email} failed (try ${e.tries}): ${msg}`);
      }
    }
  } catch (err) {
    console.error('Email worker:', err.message);
  } finally {
    busy = false;
    if (again) { again = false; setTimeout(sendWaiting, 1000); }
  }
}

function kick() { setTimeout(sendWaiting, 500); }

function start(database) {
  db = database;
  setTimeout(sendWaiting, 5000);
  setInterval(sendWaiting, 30 * 1000).unref();
}

// Retry an email staff can see failed
async function retry(database, emailId) {
  await database('email_outbox').where('email_id', emailId).whereIn('status', ['failed', 'skipped'])
    .update({ status: 'pending', tries: 0, last_error: null, created_at: database.fn.now() });
  kick();
}

function status() {
  return { mode: mode(), from: process.env.MAIL_FROM || null };
}

module.exports = { inquiryReceived, inquiryAssigned, start, retry, status, sendWaiting, firstName };

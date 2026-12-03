// AI inquiry triage. Suggests, never decides.
//
// For each new inquiry this suggests:
//   - type (donor, funder, university, business, volunteer, other)
//   - pillars it is about
//   - likely value (high / medium / low)
//   - possible spam
//   - an owner on the team
// Staff see the suggestions on the Inquiries page, can apply or change them, and every decision
// they save is logged in triage_reviews so we can measure how often the AI was right.
// Nothing is sent to anyone and nothing changes automatically.
//
// How it works (two layers):
//   1. Rules: keyword patterns, links, money amounts, the giving range. Always on, instant, free.
//   2. AI model: a small open sentence-embedding model (all-MiniLM-L6-v2, ~23 MB) that runs ON THIS
//      SERVER with transformers.js. It compares the message with short example descriptions of each
//      type and pillar. It catches wording the rules miss ("we'd love to cover a child's school costs").
//      No outside AI company is involved and nothing leaves the server after the one-time download.
// If the model can't load (no internet on first run, low memory), triage keeps working on rules alone
// and the panel says "Rules only".
//
// Privacy: the model only ever sees the organisation name and the message, with email addresses,
// phone numbers and links removed. Inquiries come from donors and partners, never from beneficiaries.
//
// Settings: TRIAGE_AI=false turns the model off (rules only). TRIAGE_MODEL picks another model.
// TRIAGE_MODEL=fake is for automated tests.
const path = require('path');

const TYPES = ['donor', 'funder', 'university', 'business', 'volunteer', 'other'];
const PILLARS = ['basic-needs', 'education', 'jobs'];

// ---------- Layer 1: rules ----------
const RULES = {
  type: {
    funder: [/\bfoundations?\b/, /\bgrants?\b|\bgrant-?making\b/, /\bcharitable trust\b|\bfamily trust\b/, /\bproposals?\b/, /\bfunding (cycle|round|priorit)/, /\bphilanthrop/, /\bletter of (inquiry|intent)\b|\bLOI\b/i, /\bprogram officer\b/, /\bdue diligence\b/, /\bmulti-?year\b/, /\baudited (accounts|financials)\b/],
    university: [/\buniversit/, /\bcollege\b/, /\bprofessor\b|\blecturer\b/, /\bfaculty\b/, /\bcapstone\b/, /\bsemester\b/, /\bclass project\b|\bcourse project\b/, /\bdepartment of\b/, /\bstudent teams?\b/, /\bthesis\b|\bresearch project\b/, /\bBYU\b/i],
    business: [/\bour (company|firm|business|team at)\b/, /\bcorporate\b|\bCSR\b/i, /\bNGO\b/i, /\bin-?kind\b/, /\bsuppl(y|ier|ies)\b/, /\bequipment\b/, /\b(we|our company) (manufacture|sell|distribute)\b/, /\bpartner(ship)? (with|between) (our|your) (organi[sz]ation|business)/, /\bmatching gifts?\b/, /\bemployees? (giving|volunteer)/, /\bltd\b|\binc\b|\bllc\b|\bpty\b/],
    volunteer: [/\bvolunteer/, /\bmentor(ing)?\b/, /\bmy (time|skills|experience)\b/, /\bretired\b/, /\bserve (as|with|in)\b/, /\bteach (a|some|english)/, /\btravel (to|there)\b|\bcome (to|over to) (honiara|the solomon)/, /\bon the ground\b/],
    donor: [/\bdonat(e|ion|ing)/, /\bgive\b|\bgiving\b/, /\bgift\b/, /\bsponsor (a|one|two) (child|student|family)/, /\bmonthly\b/, /\bcontribut/, /\bmy (wife|husband|family)\b/, /\bour family\b/, /\btax[- ]deductible\b/, /\bin memory of\b/],
  },
  pillar: {
    'basic-needs': [/\bwater\b/, /\btanks?\b/, /\bsanitation\b|\btoilets?\b/, /\bhous(e|es|ing)\b|\bhomes?\b/, /\broofs?\b|\bshelter\b/, /\bcyclone\b|\bdisaster\b|\bflood/, /\bwidows?\b|\belderly\b/, /\bfood\b/, /\bhygiene\b|\bwashing\b/, /\brepairs?\b/, /\bbasic needs\b/],
    education: [/\bschool/, /\beducation/, /\btuition\b|\bschool fees\b/, /\buniforms?\b/, /\bbooks?\b/, /\bscholarships?\b/, /\bliteracy\b/, /\bsponsor (a|one|two) (child|student)/, /\bkids?\b|\bchildren\b/, /\bteach/],
    jobs: [/\bjobs?\b/, /\bsmall business/, /\bemploy/, /\bentrepreneur/, /\bmicro-?(loan|finance|enterprise)/, /\bvocational\b|\bskills training\b|\btrade skills\b/, /\bfarm/, /\bsewing\b/, /\bcaf[eé]\b/, /\bincome\b|\blivelihood/, /\bstart(ing)? (a|their own) business\b/],
  },
  spam: [/\bseo\b/i, /\bbacklinks?\b/, /\bcrypto|\bbitcoin\b|\bforex\b/, /\bcasino\b|\bbetting\b/, /\bloan offer\b|\binstant loan\b/, /\bguaranteed\b/, /\brank(ing)? (your site |)(on|in) google\b|\bfirst page of google\b/, /\bweb ?(site )?design services\b|\bapp development services\b/, /\bclick here\b/, /\bviagra\b|\bcialis\b/, /\bbuy now\b|\blimited offer\b/, /\bour agency\b/, /\b(more|generate|qualified) (leads|traffic)\b/, /\bwhats ?app me\b|\btelegram\b/, /\binvestment opportunity\b|\bdouble your\b/, /\bdear sir\/?madam\b/, /\bunsubscribe\b/, /\bguest post/],
};

const BIG_GIFT = /\b(major gift|large gift|significant (gift|donation|support)|multi-?year|annual (gift|grant)|endow|matching gifts?|legacy|bequest)\b/;
const MONEY = /(?:\$|usd|us\$|aud|nzd|sbd)\s?(\d[\d,]*(?:\.\d+)?)\s?(k|m|thousand|million)?|(\d[\d,]*(?:\.\d+)?)\s?(k|thousand|million)?\s?(?:dollars|usd)/gi;

const hits = (text, patterns) => patterns.filter((re) => re.test(text)).map((re) => {
  const m = text.match(re);
  return m ? m[0].trim() : '';
});

function largestAmount(text) {
  let best = 0;
  for (const m of text.matchAll(MONEY)) {
    const raw = m[1] || m[3];
    const unit = (m[2] || m[4] || '').toLowerCase();
    let n = parseFloat(String(raw).replace(/,/g, ''));
    if (!Number.isFinite(n)) continue;
    if (unit === 'k' || unit === 'thousand') n *= 1000;
    if (unit === 'm' || unit === 'million') n *= 1e6;
    best = Math.max(best, n);
  }
  return best;
}

// The text the AI model sees: organisation + message, with contact details stripped out
function textForModel(inq) {
  return [inq.organization, inq.message].filter(Boolean).join('. ')
    .replace(/\S+@\S+\.\S+/g, '[email]')
    .replace(/https?:\/\/\S+|www\.\S+/gi, '[link]')
    .replace(/\+?\d[\d\s().-]{7,}\d/g, '[phone]')
    .slice(0, 2000);
}

// ---------- Layer 2: the AI model (optional) ----------
// Short descriptions of each label. The model compares the inquiry with these.
const EXAMPLES = {
  type: {
    donor: ['I would like to make a personal donation', 'My family wants to give money each month to help', 'How can I donate to sponsor a child', 'I want to give a gift in memory of my mother'],
    funder: ['Our foundation reviews grant proposals for projects', 'We are a charitable trust interested in funding a program', 'Please send a proposal and budget for our grant cycle', 'Our philanthropic fund supports clean water programs'],
    university: ['Our university students want a real-world project', 'I am a professor looking for a class project with a nonprofit', 'Our capstone team would like to work with your organization', 'Faculty and students could help with research'],
    business: ['Our company would like to partner with your organization', 'We can donate equipment and supplies from our business', 'Our corporate social responsibility team wants to help', 'We are an NGO interested in working together'],
    volunteer: ['I would like to volunteer my time', 'I could mentor your staff or teach skills', 'I am retired and want to serve in the Solomon Islands', 'Can I come and help on the ground'],
    other: ['I have a general question about your organization', 'I am a journalist writing a story', 'Are you hiring staff'],
  },
  pillar: {
    'basic-needs': ['clean water tanks and sanitation for families', 'repairing homes and shelter after a cyclone', 'helping widows and the elderly with safe housing'],
    education: ['paying school fees uniforms and books for children', 'sponsoring a student through school', 'education and literacy for kids'],
    jobs: ['creating jobs and small businesses', 'training people to run their own business', 'employment income and vocational skills'],
  },
  spam: ['We offer SEO services to rank your website on Google', 'Buy cheap backlinks and get more traffic', 'Crypto investment opportunity, double your money', 'Our agency builds websites and apps at low prices'],
};

const aiEnabled = () => String(process.env.TRIAGE_AI || 'true').toLowerCase() !== 'false';
const MODEL = () => process.env.TRIAGE_MODEL || 'Xenova/all-MiniLM-L6-v2';
let embedPromise = null;
let pipe = null; // the loaded model, kept so it can be closed cleanly
let exampleVecs = null;
let aiProblem = null;

async function loadModel() {
  if (MODEL() === 'fake') return fakeEmbed;
  if (!embedPromise) {
    embedPromise = (async () => {
      const { pipeline, env } = await import('@huggingface/transformers');
      env.cacheDir = path.resolve(process.env.TRANSCRIBE_CACHE || path.join(__dirname, '..', '.model-cache'));
      const fe = await pipeline('feature-extraction', MODEL(), { dtype: 'q8' });
      pipe = fe;
      return async (texts) => (await fe(texts, { pooling: 'mean', normalize: true })).tolist();
    })().catch((e) => { embedPromise = null; throw e; });
  }
  return embedPromise;
}

// Test stand-in: counts shared words, so tests can run with no model download.
async function fakeEmbed(texts) {
  const vocab = ['donat', 'give', 'grant', 'foundation', 'universit', 'student', 'company', 'equipment', 'volunteer', 'mentor', 'water', 'house', 'school', 'fees', 'job', 'business', 'seo', 'crypto'];
  return texts.map((t) => {
    const v = vocab.map((w) => (String(t).toLowerCase().includes(w) ? 1 : 0));
    const n = Math.hypot(...v) || 1;
    return v.map((x) => x / n);
  });
}

const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);

async function modelScores(text) {
  if (!aiEnabled()) return null;
  try {
    const embed = await loadModel();
    if (!exampleVecs) {
      exampleVecs = {};
      for (const group of Object.keys(EXAMPLES)) {
        if (group === 'spam') { exampleVecs.spam = await embed(EXAMPLES.spam); continue; }
        exampleVecs[group] = {};
        for (const [label, list] of Object.entries(EXAMPLES[group])) exampleVecs[group][label] = await embed(list);
      }
    }
    const [v] = await embed([text]);
    const best = (vecs) => Math.max(...vecs.map((e) => dot(v, e)));
    const out = { type: {}, pillar: {}, spam: best(exampleVecs.spam) };
    for (const t of TYPES) out.type[t] = best(exampleVecs.type[t]);
    for (const p of PILLARS) out.pillar[p] = best(exampleVecs.pillar[p]);
    aiProblem = null;
    return out;
  } catch (e) {
    aiProblem = e.message;
    return null;
  }
}

// Similarity of ~0.15 means unrelated, ~0.6 means very close: map that to 0..1
const scale = (sim) => Math.max(0, Math.min(1, (sim - 0.15) / 0.45));
const fromHits = (n) => 1 - Math.exp(-0.9 * n); // 0 hits = 0, 1 = 0.59, 2 = 0.83

// ---------- Putting it together ----------
// inq: { inquiry_type, organization, message, giving_range, support_types, university_program }
// Returns suggestions plus the reasons shown to staff.
async function analyze(inq) {
  const text = `${inq.organization || ''} ${inq.message || ''} ${inq.university_program || ''}`.toLowerCase();
  const ai = await modelScores(textForModel(inq));
  const w = ai ? 0.5 : 0; // how much the AI counts when it is available
  const reasons = [];

  // Spam
  const spamWords = hits(text, RULES.spam);
  const links = (String(inq.message || '').match(/https?:\/\/|www\./gi) || []).length;
  const letters = String(inq.message || '').replace(/[^a-z]/gi, '');
  const shouting = letters.length > 20 && letters.replace(/[^A-Z]/g, '').length / letters.length > 0.6;
  let spamRule = 0.35 * spamWords.length + (links >= 2 ? 0.45 : links ? 0.15 : 0) + (shouting ? 0.2 : 0);
  spamRule = Math.min(1, spamRule);
  const spamScore = ai ? (1 - w) * spamRule + w * scale(ai.spam) : spamRule;
  const isSpam = spamScore >= 0.5;
  if (spamWords.length) reasons.push(`Spam words: ${spamWords.slice(0, 3).map((x) => `"${x}"`).join(', ')}`);
  if (links >= 2) reasons.push(`${links} links in the message`);

  // Type: the form's own choice counts as a head start
  const typeScores = {};
  for (const t of TYPES) {
    const h = t === 'other' ? [] : hits(text, RULES.type[t]);
    const rule = fromHits(h.length);
    typeScores[t] = (ai ? (1 - w) * rule + w * scale(ai.type[t]) : rule) + (t === inq.inquiry_type ? 0.3 : 0);
    if (h.length && t !== inq.inquiry_type) typeScores[`_${t}`] = h;
  }
  let type = TYPES.reduce((a, b) => (typeScores[b] > typeScores[a] ? b : a), inq.inquiry_type || 'other');
  if (typeScores[type] < 0.35) type = inq.inquiry_type || 'other';
  if (inq.inquiry_type && type !== inq.inquiry_type) {
    const words = typeScores[`_${type}`];
    reasons.push(`Reads like ${type === 'other' ? 'something else' : `a ${type}`}${words ? ` (${words.slice(0, 3).map((x) => `"${x}"`).join(', ')})` : ''}; the form said ${inq.inquiry_type}`);
  }

  // Pillars
  const pillarScores = {};
  for (const p of PILLARS) {
    const h = hits(text, RULES.pillar[p]);
    const rule = fromHits(h.length);
    pillarScores[p] = ai ? (1 - w) * rule + w * scale(ai.pillar[p]) : rule;
  }
  const ranked = PILLARS.slice().sort((a, b) => pillarScores[b] - pillarScores[a]);
  let pillars = ranked.filter((p) => pillarScores[p] >= 0.45);
  if (!pillars.length && pillarScores[ranked[0]] >= 0.25) pillars = [ranked[0]];

  // Likely value
  let points = 0;
  const amount = largestAmount(String(inq.message || ''));
  if (type === 'funder') { points += 2; reasons.push('Foundation or funder'); }
  if (type === 'business' || type === 'university') points += 1;
  if (inq.organization && String(inq.organization).trim().length > 2) points += 1;
  const range = String(inq.giving_range || '');
  if (/^(25000|10000|5000)/.test(range)) { points += 3; reasons.push('Giving range $5,000 or more'); }
  else if (/^1000/.test(range)) { points += 2; reasons.push('Giving range $1,000 to $4,999'); }
  if (amount >= 10000) { points += 3; reasons.push(`Mentions about $${Math.round(amount).toLocaleString('en-US')}`); }
  else if (amount >= 1000) { points += 2; reasons.push(`Mentions about $${Math.round(amount).toLocaleString('en-US')}`); }
  if (BIG_GIFT.test(text)) { points += 2; reasons.push(`Mentions "${text.match(BIG_GIFT)[0]}"`); }
  if (/\bmonthly\b|\brecurring\b|\bevery month\b/.test(text)) points += 1;
  if (String(inq.message || '').length > 400) points += 1;
  let value = points >= 4 ? 'high' : points >= 2 ? 'medium' : 'low';
  if (isSpam) value = 'low';

  // Confidence: how clearly the winning type beat the runner-up
  const sorted = TYPES.map((t) => typeScores[t]).sort((a, b) => b - a);
  const confidence = Math.max(0, Math.min(1, 0.5 + (sorted[0] - sorted[1])));

  return {
    type, pillars, value, isSpam, spamScore: Number(spamScore.toFixed(2)),
    confidence: Number(confidence.toFixed(2)),
    method: ai ? 'ai+rules' : 'rules',
    model: ai ? MODEL() : null,
    reasons,
  };
}

// ---------- Owner suggestion (uses the database) ----------
// Whoever usually handles this type of inquiry; otherwise the admin/editor with the fewest open ones.
async function suggestOwner(db, type) {
  const staff = await db('users').whereIn('role', ['admin', 'editor']).where('is_active', true).select('user_id', 'full_name');
  if (!staff.length) return { ownerId: null, why: null };
  const ids = staff.map((s) => s.user_id);
  const usual = await db('inquiries').where('inquiry_type', type).whereIn('owner_user_id', ids)
    .groupBy('owner_user_id').select('owner_user_id').count({ n: '*' }).orderBy('n', 'desc').first();
  if (usual && Number(usual.n) >= 2) {
    const s = staff.find((x) => x.user_id === usual.owner_user_id);
    return { ownerId: s.user_id, why: `${s.full_name} usually handles ${type} inquiries` };
  }
  const load = await db('inquiries').whereNot('status', 'closed').whereIn('owner_user_id', ids)
    .groupBy('owner_user_id').select('owner_user_id').count({ n: '*' });
  const open = Object.fromEntries(load.map((r) => [r.owner_user_id, Number(r.n)]));
  const s = staff.slice().sort((a, b) => (open[a.user_id] || 0) - (open[b.user_id] || 0))[0];
  return { ownerId: s.user_id, why: `${s.full_name} has the fewest open inquiries` };
}

// Triage one saved inquiry and store the suggestions
async function triageInquiry(db, inquiryId) {
  const inq = await db('inquiries').where('inquiry_id', inquiryId).first();
  if (!inq) return null;
  const r = await analyze(inq);
  const owner = await suggestOwner(db, r.type);
  const pillarIds = r.pillars.length ? await db('pillars').whereIn('slug', r.pillars).pluck('pillar_id') : [];
  const row = {
    inquiry_id: inquiryId,
    suggested_type: r.type,
    likely_value: r.value,
    is_spam: r.isSpam,
    spam_score: r.spamScore,
    suggested_owner_id: owner.ownerId,
    confidence: r.confidence,
    reasons: (owner.why ? r.reasons.concat(owner.why) : r.reasons).join('\n') || null,
    method: r.method,
    model: r.model,
    created_at: db.fn.now(),
  };
  await db.transaction(async (trx) => {
    await trx('inquiry_triage').insert(row).onConflict('inquiry_id').merge();
    await trx('inquiry_triage_pillars').where('inquiry_id', inquiryId).del();
    if (pillarIds.length) await trx('inquiry_triage_pillars').insert(pillarIds.map((p) => ({ inquiry_id: inquiryId, pillar_id: p })));
  });
  row.pillar_ids = pillarIds;
  return row;
}

// Background: triage anything new that hasn't been triaged (e.g. arrived while the server restarted)
let db = null;
let busy = false;
async function sweep() {
  if (!db || busy) return;
  busy = true;
  try {
    const todo = await db('inquiries as i').leftJoin('inquiry_triage as t', 't.inquiry_id', 'i.inquiry_id')
      .whereNull('t.inquiry_id').where('i.created_at', '>', db.raw("now() - interval '60 days'"))
      .orderBy('i.inquiry_id').limit(20).pluck('i.inquiry_id');
    for (const id of todo) await triageInquiry(db, id);
  } catch (e) {
    if (!/inquiry_triage/.test(e.message)) console.error('Triage:', e.message);
  } finally {
    busy = false;
  }
}

function start(database) {
  db = database;
  setTimeout(sweep, 3000);
  setInterval(sweep, 2 * 60 * 1000).unref();
}

// Call right after a new inquiry is saved. Never slows down or breaks the form.
function kick(id) {
  if (!db) return;
  triageInquiry(db, id).catch((e) => console.error('Triage:', e.message));
}

// Record what staff chose next to what triage suggested (accuracy tracking).
// Only fields that changed since the last saved decision are logged.
async function recordReview(trx, inquiryId, userId, chosen) {
  const t = await trx('inquiry_triage').where('inquiry_id', inquiryId).first();
  if (!t) return;
  const tPillars = await trx('inquiry_triage_pillars').where('inquiry_id', inquiryId).pluck('pillar_id');
  const suggested = {
    type: t.suggested_type,
    pillars: tPillars.slice().sort((a, b) => a - b).join(','),
    value: t.likely_value,
    spam: t.is_spam ? 'spam' : 'not_spam',
    owner: t.suggested_owner_id ? String(t.suggested_owner_id) : '',
  };
  const last = await trx('triage_reviews').where('inquiry_id', inquiryId)
    .distinctOn('field').orderBy([{ column: 'field' }, { column: 'review_id', order: 'desc' }]).select('field', 'chosen');
  const prev = Object.fromEntries(last.map((r) => [r.field, r.chosen]));
  const rows = [];
  for (const [field, value] of Object.entries(chosen)) {
    if (value == null || value === '') continue; // no decision made (e.g. owner left blank)
    const v = String(value);
    if (prev[field] === v) continue;
    rows.push({ inquiry_id: inquiryId, field, suggested: suggested[field] ?? '', chosen: v, agreed: suggested[field] === v, user_id: userId });
  }
  if (rows.length) await trx('triage_reviews').insert(rows);
}

// Accuracy so far: for each field, the latest staff decision on each inquiry vs. the suggestion
async function accuracy(database) {
  const rows = await database.raw(`
    SELECT field, COUNT(*)::int AS reviewed, COUNT(*) FILTER (WHERE agreed)::int AS agreed
    FROM (SELECT DISTINCT ON (inquiry_id, field) inquiry_id, field, agreed FROM triage_reviews ORDER BY inquiry_id, field, review_id DESC) x
    GROUP BY field`);
  return Object.fromEntries(rows.rows.map((r) => [r.field, r]));
}

// Free the model before a script exits (avoids a harmless "mutex lock failed" message on Macs)
async function close() {
  if (pipe && typeof pipe.dispose === 'function') await pipe.dispose().catch(() => {});
  pipe = null;
  embedPromise = null;
}

function status() {
  return { aiEnabled: aiEnabled(), model: MODEL(), problem: aiProblem };
}

module.exports = { close, analyze, triageInquiry, suggestOwner, start, kick, recordReview, accuracy, status, TYPES, PILLARS, textForModel };

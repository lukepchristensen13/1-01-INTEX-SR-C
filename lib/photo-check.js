// Photo checks, made ON THIS SERVER after each field photo arrives (never on the phones).
//
//  1. Simple measurements, always on (no AI, no download):
//       - a "fingerprint" (difference hash) to spot the same photo sent twice or reused,
//       - brightness (too dark?) and sharpness (too blurry?).
//  2. Photo privacy check, when PHOTO_PRIVACY_CHECK=true:
//       an open object-detection model looks for people. If it finds someone in a photo the field
//       officer said has no people in it, the photo is kept OFF the public website and flagged for
//       the reviewer, who decides. The model (about 40 MB) downloads once from Hugging Face; after
//       that no photo leaves the server.
//
// Settings (.env or Elastic Beanstalk):
//   PHOTO_PRIVACY_CHECK=true              turn on the person check (off by default)
//   PHOTO_CHECK_MODEL=Xenova/detr-resnet-50  about 40 MB, a second or two per photo
//   PHOTO_CHECK_CACHE=./.model-cache      where the model is kept after its one-time download
// For automated tests only: PHOTO_CHECK_MODEL=fake "sees" a person in every photo.
const path = require('path');

const peopleCheckOn = () => String(process.env.PHOTO_PRIVACY_CHECK || '').toLowerCase() === 'true';
const MODEL = () => process.env.PHOTO_CHECK_MODEL || 'Xenova/detr-resnet-50';
const PERSON_SCORE = 0.6; // how sure the model must be before a person counts
const MAX_TRIES = 3;
const CHECK_EVERY = 5 * 60 * 1000;

// Thresholds measured on SRCA field photos (800 px JPEGs like the phones send):
// normal photos score 37-53 sharpness and 100+ brightness; badly blurred ~8-13; very dark ~16-22.
const DARK_BELOW = 45;
const BLURRY_BELOW = 15;

let db = null;
let running = false;
let detectorPromise = null;
let lastProblem = null;

function sharpLib() {
  try { return require('sharp'); } catch (e) { return null; }
}

// Fingerprint + brightness + sharpness
async function measure(buf) {
  const sharp = sharpLib();
  if (!sharp) throw new Error('The image library (sharp) is not installed. Run npm install.');
  const grey = sharp(buf).rotate().greyscale();
  // Difference hash: shrink to 9 x 8, compare each pixel with its right-hand neighbour -> 64 bits
  const tiny = await grey.clone().resize(9, 8, { fit: 'fill' }).raw().toBuffer();
  let bits = '';
  for (let y = 0; y < 8; y += 1) for (let x = 0; x < 8; x += 1) bits += tiny[y * 9 + x] > tiny[y * 9 + x + 1] ? '1' : '0';
  const phash = BigInt(`0b${bits}`).toString(16).padStart(16, '0');
  const small = grey.clone().resize(256, 256, { fit: 'inside' });
  const px = await small.clone().raw().toBuffer();
  let sum = 0;
  for (const v of px) sum += v;
  // Sharpness: how much the edges stand out (spread of a Laplacian edge filter)
  const edges = await small.clone().convolve({ width: 3, height: 3, kernel: [0, 1, 0, 1, -4, 1, 0, 1, 0], offset: 128 }).raw().toBuffer();
  let mean = 0;
  for (const v of edges) mean += v;
  mean /= edges.length;
  let varSum = 0;
  for (const v of edges) varSum += (v - mean) ** 2;
  return { phash, brightness: sum / px.length, sharpness: Math.sqrt(varSum / edges.length) };
}

function loadDetector() {
  if (!detectorPromise) {
    detectorPromise = (async () => {
      const { pipeline, env } = await import('@huggingface/transformers');
      env.cacheDir = path.resolve(process.env.PHOTO_CHECK_CACHE || process.env.TRANSCRIBE_CACHE || path.join(__dirname, '..', '.model-cache'));
      return pipeline('object-detection', MODEL(), { dtype: 'q8' });
    })().catch((e) => { detectorPromise = null; throw e; });
  }
  return detectorPromise;
}

// Highest "person" score the model gives (0 = nobody)
async function personScore(buf) {
  if (MODEL() === 'fake') return 0.9;
  let detector;
  try {
    detector = await loadDetector();
  } catch (e) {
    const err = new Error(`The photo check model could not load: ${e.message}`);
    err.modelProblem = true;
    throw err;
  }
  const { RawImage } = await import('@huggingface/transformers');
  const image = await RawImage.fromBlob(new Blob([buf]));
  const found = await detector(image, { threshold: 0.3 });
  return found.filter((f) => f.label === 'person').reduce((m, f) => Math.max(m, f.score), 0);
}

async function claimNext() {
  const r = await db.raw(`
    UPDATE entry_photos SET check_status = 'working', check_attempts = check_attempts + 1
    WHERE photo_id = (
      SELECT photo_id FROM entry_photos WHERE check_status = 'pending'
      ORDER BY photo_id LIMIT 1 FOR UPDATE SKIP LOCKED)
    RETURNING photo_id, entry_id, data, officer_said_person, is_public, check_attempts`);
  return r.rows[0] || null;
}

async function checkOne(photo) {
  const m = await measure(photo.data);
  const update = {
    phash: m.phash, brightness: Math.round(m.brightness), sharpness: Math.round(m.sharpness * 10) / 10,
    checked_at: db.fn.now(), check_error: null, check_status: 'done',
  };
  if (peopleCheckOn()) {
    const score = await personScore(photo.data);
    update.person_score = Math.round(score * 100) / 100;
    update.check_model = MODEL();
    // The officer said nobody is in this photo (or, for older reports, nobody gave consent),
    // but the model sees a person: keep it off the website until a reviewer decides.
    const consents = await db('consents').where('entry_id', photo.entry_id).count({ n: '*' }).first();
    const saidNobody = photo.officer_said_person === false || (photo.officer_said_person == null && Number(consents.n) === 0);
    if (score >= PERSON_SCORE && saidNobody) {
      update.ai_person_flag = true;
      update.is_public = false;
    }
  }
  await db('entry_photos').where('photo_id', photo.photo_id).update(update);
}

async function work() {
  if (running || !db) return;
  running = true;
  try {
    for (;;) {
      const photo = await claimNext();
      if (!photo) break;
      try {
        await checkOne(photo);
        lastProblem = null;
      } catch (e) {
        if (e.modelProblem) {
          lastProblem = e.message.slice(0, 300);
          await db('entry_photos').where('photo_id', photo.photo_id).update({ check_status: 'pending', check_attempts: photo.check_attempts - 1 });
          console.error(`[photo-check] ${lastProblem}`);
          break;
        }
        await db('entry_photos').where('photo_id', photo.photo_id).update({
          check_status: photo.check_attempts >= MAX_TRIES ? 'failed' : 'pending', check_error: String(e.message || e).slice(0, 300),
        });
      }
    }
  } catch (e) {
    console.error('[photo-check] stopped:', e.message); // e.g. database not migrated yet
  } finally {
    running = false;
  }
}

function kick() {
  if (db) setImmediate(() => { work(); });
}

function start(knex) {
  db = knex;
  db('entry_photos').where('check_status', 'working').update({ check_status: 'pending' })
    .catch(() => {})
    .then(kick);
  setInterval(kick, CHECK_EVERY).unref();
}

// Hamming distance between two 16-hex-digit fingerprints (0 = identical picture)
function hashDistance(a, b) {
  if (!a || !b) return 64;
  let x = BigInt(`0x${a}`) ^ BigInt(`0x${b}`);
  let n = 0;
  while (x) { n += Number(x & 1n); x >>= 1n; }
  return n;
}

const status = () => ({ peopleCheck: peopleCheckOn(), model: MODEL(), problem: lastProblem, sharp: Boolean(sharpLib()) });

module.exports = { start, kick, status, measure, hashDistance, DARK_BELOW, BLURRY_BELOW };

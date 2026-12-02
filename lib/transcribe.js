// Voice-note transcripts, made ON THIS SERVER (never on the phones, never by an outside AI company).
//
// How it works
//  - A field officer's voice clip arrives (routes/api.js) -> saved with transcript_status 'pending'.
//  - This worker takes pending clips one at a time, turns the audio into 16 kHz sound with ffmpeg,
//    and runs Whisper (an open speech-recognition model) with transformers.js.
//  - The text is saved as an AI draft. Staff see it on the admin entry page and can correct it.
//    The recording stays the official record.
//
// Settings (.env or Elastic Beanstalk):
//   TRANSCRIBE_AUDIO=true             turn it on (off by default)
//   TRANSCRIBE_MODEL=Xenova/whisper-base   ~80 MB, fine on a 2 GB server.
//                    Xenova/whisper-small  ~250 MB, more accurate, needs ~4 GB RAM.
//   TRANSCRIBE_CACHE=./.model-cache   where the model is kept after its one-time download.
// The model is downloaded once from Hugging Face the first time it runs. After that no audio or text
// leaves the server. Pijin is not one of Whisper's languages, so it writes the closest English:
// treat every transcript as a draft.
//
// For automated tests only: TRANSCRIBE_MODEL=fake skips the model and writes "Test transcript ...".
const path = require('path');
const { spawn } = require('child_process');

const enabled = () => String(process.env.TRANSCRIBE_AUDIO || '').toLowerCase() === 'true';
const MODEL = () => process.env.TRANSCRIBE_MODEL || 'Xenova/whisper-base';
const MAX_TRIES = 3;
const CHECK_EVERY = 5 * 60 * 1000;

let db = null;
let running = false;
let asrPromise = null;
let lastProblem = null; // shown to staff when the model can't load (e.g. no internet on first run)

function ffmpegPath() {
  try { return require('ffmpeg-static') || 'ffmpeg'; } catch (e) { return 'ffmpeg'; }
}

// Any audio the phones send (WebM/Ogg Opus, MP4/AAC) -> raw 16 kHz mono samples for Whisper
function decodeToPcm(buf) {
  return new Promise((resolve, reject) => {
    const ff = spawn(ffmpegPath(), ['-hide_banner', '-loglevel', 'error', '-i', 'pipe:0', '-ac', '1', '-ar', '16000', '-f', 'f32le', 'pipe:1']);
    const out = [];
    let err = '';
    ff.stdout.on('data', (d) => out.push(d));
    ff.stderr.on('data', (d) => { err += d; });
    ff.on('error', (e) => reject(new Error(`ffmpeg could not start: ${e.message}`)));
    ff.on('close', (code) => {
      if (code !== 0) return reject(new Error(`ffmpeg could not read the audio: ${err.trim().slice(0, 200)}`));
      const all = Buffer.concat(out);
      const pcm = new Float32Array(all.buffer, all.byteOffset, Math.floor(all.length / 4));
      resolve(Float32Array.from(pcm)); // copy: aligned, independent of the buffer
    });
    ff.stdin.on('error', () => {}); // ffmpeg may stop reading early on bad input; 'close' reports it
    ff.stdin.end(buf);
  });
}

function loadModel() {
  if (!asrPromise) {
    asrPromise = (async () => {
      const { pipeline, env } = await import('@huggingface/transformers');
      env.cacheDir = path.resolve(process.env.TRANSCRIBE_CACHE || path.join(__dirname, '..', '.model-cache'));
      return pipeline('automatic-speech-recognition', MODEL(), { dtype: 'q8' });
    })().catch((e) => { asrPromise = null; throw e; });
  }
  return asrPromise;
}

async function transcribe(buf) {
  const pcm = await decodeToPcm(buf);
  const seconds = Math.round(pcm.length / 16000);
  if (MODEL() === 'fake') return `Test transcript (${seconds} s of audio).`;
  let asr;
  try {
    asr = await loadModel();
  } catch (e) {
    const err = new Error(`The speech model could not load: ${e.message}`);
    err.modelProblem = true;
    throw err;
  }
  const out = await asr(pcm, { language: 'english', task: 'transcribe', chunk_length_s: 30, stride_length_s: 5 });
  return String((out && out.text) || '').replace(/\s+/g, ' ').trim();
}

// Take the next waiting clip. "SKIP LOCKED" means two servers never work on the same clip.
async function claimNext() {
  const r = await db.raw(`
    UPDATE entry_audio SET transcript_status = 'working', transcript_attempts = transcript_attempts + 1
    WHERE audio_id = (
      SELECT audio_id FROM entry_audio WHERE transcript_status = 'pending'
      ORDER BY audio_id LIMIT 1 FOR UPDATE SKIP LOCKED)
    RETURNING audio_id, data, transcript_attempts`);
  return r.rows[0] || null;
}

async function work() {
  if (running || !db || !enabled()) return;
  running = true;
  try {
    for (;;) {
      const clip = await claimNext();
      if (!clip) break;
      try {
        const text = await transcribe(clip.data);
        await db('entry_audio').where('audio_id', clip.audio_id).update({
          transcript: text || '(No speech heard.)', transcript_status: 'done', transcript_model: MODEL(),
          transcribed_at: db.fn.now(), transcript_error: null, transcript_edited_by: null,
        });
        lastProblem = null;
      } catch (e) {
        if (e.modelProblem) {
          // Not this clip's fault: put it back without using up a try, and wait for the next check
          lastProblem = e.message.slice(0, 300);
          await db('entry_audio').where('audio_id', clip.audio_id).update({ transcript_status: 'pending', transcript_attempts: clip.transcript_attempts - 1 });
          console.error(`[transcribe] ${lastProblem}`);
          break;
        }
        await db('entry_audio').where('audio_id', clip.audio_id).update({
          transcript_status: clip.transcript_attempts >= MAX_TRIES ? 'failed' : 'pending',
          transcript_error: String(e.message || e).slice(0, 300),
        });
      }
    }
  } catch (e) {
    console.error('[transcribe] stopped:', e.message); // e.g. database not migrated yet
  } finally {
    running = false;
  }
}

// Start a run soon (after a clip arrives, or a staff member asks again)
function kick() {
  if (enabled() && db) setImmediate(() => { work(); });
}

// Called once when the server starts
function start(knex) {
  db = knex;
  if (!enabled()) return;
  // A clip that was mid-way when the server stopped goes back in the queue
  db('entry_audio').where('transcript_status', 'working').update({ transcript_status: 'pending' })
    .catch(() => {})
    .then(kick);
  setInterval(kick, CHECK_EVERY).unref();
}

const status = () => ({ enabled: enabled(), model: MODEL(), problem: lastProblem });

module.exports = { start, kick, status, decodeToPcm };

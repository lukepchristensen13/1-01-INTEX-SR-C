// Reviewer checks: short notes that help staff review field entries faster and more carefully.
// They are advice only: they never block approving or rejecting, and they can be wrong.
//
//  - Numbers that are very different from this project's other reports (a typo like 600 for 60)
//  - The same report sent twice (same project, date and numbers)
//  - Recorded far from where the project is (GPS)
//  - A date in the future, or long before the report reached the office
//  - Photos: the same photo used twice, very dark, blurry, or (photo privacy check)
//    a person the officer said wasn't in it
const { hashDistance, DARK_BELOW, BLURRY_BELOW } = require('./photo-check');

const METRICS = [
  { key: 'people_served', label: 'People served', minGap: 10 },
  { key: 'employees', label: 'Employees', minGap: 5 },
  { key: 'hours_worked', label: 'Hours worked', minGap: 40 },
  { key: 'monthly_revenue', label: 'Monthly revenue (SBD)', minGap: 500 },
];
const FAR_KM = 25;          // GPS further than this from the project's location
const SAME_PHOTO = 6;       // fingerprints this close are the same picture (re-sent photos score ~2, different ones ~30)
const LATE_DAYS = 60;       // visit date this long before the report arrived

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const fmt = (n) => Number(n).toLocaleString('en-AU', { maximumFractionDigits: 0 });
function km(lat1, lng1, lat2, lng2) {
  const r = (d) => (d * Math.PI) / 180;
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lng2 - lng1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}
const day = (d) => new Date(d).toISOString().slice(0, 10);

// Returns a Map: entry_id -> [{ level: 'warn' | 'info', text, link? }]
async function checksFor(db, entryIds) {
  const result = new Map(entryIds.map((id) => [id, []]));
  if (!entryIds.length) return result;
  const entries = await db('field_entries as e').join('projects as p', 'p.project_id', 'e.project_id')
    .whereIn('e.entry_id', entryIds)
    .select('e.entry_id', 'e.project_id', 'e.entry_date', 'e.created_at', 'e.latitude', 'e.longitude',
      'e.people_served', 'e.employees', 'e.hours_worked', 'e.monthly_revenue', 'p.latitude as p_lat', 'p.longitude as p_lng');
  const history = await db('field_entries').whereIn('project_id', [...new Set(entries.map((e) => e.project_id))])
    .whereNot('review_status', 'rejected')
    .select('entry_id', 'project_id', 'entry_date', 'people_served', 'employees', 'hours_worked', 'monthly_revenue')
    .orderBy('entry_date', 'desc');
  // Photo checks are optional: before `npm run db:migrate` the columns don't exist yet
  const photos = await db('entry_photos').whereIn('entry_id', entryIds).orderBy('photo_id')
    .select('photo_id', 'entry_id', 'phash', 'brightness', 'sharpness', 'ai_person_flag', 'ai_reviewed_at').catch(() => []);
  const allHashes = photos.length ? await db('entry_photos').whereNotNull('phash').select('photo_id', 'entry_id', 'phash').catch(() => []) : [];

  for (const e of entries) {
    const out = result.get(e.entry_id);
    const others = history.filter((h) => h.project_id === e.project_id && h.entry_id !== e.entry_id);

    // Numbers far from this project's usual (last 5 reports)
    for (const m of METRICS) {
      const v = e[m.key];
      if (v == null) continue;
      const past = others.map((h) => h[m.key]).filter((x) => x != null).slice(0, 5).map(Number);
      if (past.length < 2) continue;
      const usual = median(past);
      const val = Number(v);
      if (usual > 0 && (val >= usual * 5 || val <= usual / 5) && Math.abs(val - usual) >= m.minGap) {
        out.push({ level: 'warn', text: `${m.label}: ${fmt(val)}. Other reports for this project usually say about ${fmt(usual)}. Check for a typo.` });
      }
    }

    // Same report twice
    const twin = others.find((h) => day(h.entry_date) === day(e.entry_date)
      && METRICS.every((m) => (h[m.key] == null ? null : Number(h[m.key])) === (e[m.key] == null ? null : Number(e[m.key]))));
    if (twin) out.push({ level: 'warn', text: `Looks like a repeat of entry #${twin.entry_id}: same project, date and numbers.`, link: `/admin/entries/${twin.entry_id}` });

    // Far from the project
    if (e.latitude != null && e.p_lat != null) {
      const d = km(Number(e.latitude), Number(e.longitude), Number(e.p_lat), Number(e.p_lng));
      if (d > FAR_KM) out.push({ level: 'warn', text: `Recorded about ${fmt(d)} km from where this project is. Check the project is right.` });
    }

    // Dates
    const visit = new Date(day(e.entry_date));
    if (visit > new Date(Date.now() + 36 * 3600 * 1000)) out.push({ level: 'warn', text: `The visit date (${day(e.entry_date)}) is in the future.` });
    const lateDays = Math.round((new Date(e.created_at) - visit) / 86400000);
    if (lateDays > LATE_DAYS) out.push({ level: 'info', text: `The visit was ${lateDays} days before this report reached the office.` });

    // Photos
    const mine = photos.filter((p) => p.entry_id === e.entry_id);
    mine.forEach((p, i) => {
      const n = i + 1;
      if (p.ai_person_flag && !p.ai_reviewed_at) {
        out.push({ level: 'warn', text: `Photo ${n}: the AI saw a person, but the officer said no one is in it. It is kept off the website until you choose below.` });
      }
      if (p.brightness != null && p.brightness < DARK_BELOW) out.push({ level: 'info', text: `Photo ${n} is very dark.` });
      else if (p.sharpness != null && p.sharpness < BLURRY_BELOW) out.push({ level: 'info', text: `Photo ${n} looks blurry.` });
      if (!p.phash) return;
      const same = allHashes.find((h) => h.photo_id < p.photo_id && hashDistance(h.phash, p.phash) <= SAME_PHOTO);
      if (!same) return;
      if (same.entry_id === e.entry_id) out.push({ level: 'info', text: `Photo ${n} looks the same as photo ${mine.findIndex((x) => x.photo_id === same.photo_id) + 1}.` });
      else out.push({ level: 'warn', text: `Photo ${n} looks the same as a photo in entry #${same.entry_id}.`, link: `/admin/entries/${same.entry_id}` });
    });
  }
  return result;
}

module.exports = { checksFor };

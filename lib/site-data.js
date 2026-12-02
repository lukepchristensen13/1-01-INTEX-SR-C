// Data for the public pages added in December: pillar pages, About, Contact,
// Accountability and the University project board.
// Everything here is read from the database so SRCA staff can change it in
// Admin > Public info without a developer. In preview mode (no database) the
// same functions return sample data from lib/sample-site.js instead.
const db = require('../db/knex');
const { getResults, getBusinesses } = require('./results');

const preview = () => process.env.SRCA_PREVIEW === '1';
const sample = () => require('./sample-site');

// Goals are stored one per line so staff can edit them in a plain text box
const splitGoals = (p) => ({ ...p, goals: String(p.goals || '').split('\n').map((g) => g.trim()).filter(Boolean) });

async function getPillars() {
  if (preview()) return sample().pillars;
  return (await db('pillars').orderBy('pillar_id')).map(splitGoals);
}

// Everything one pillar page needs. Returns null for an unknown slug (404).
async function getPillarPage(slug) {
  if (preview()) return sample().pillarPage(slug);
  const row = await db('pillars').where({ slug }).first();
  if (!row) return null;
  const pillar = splitGoals(row);

  const [projects, stories, photos, results] = await Promise.all([
    db('projects').where({ pillar_id: pillar.pillar_id, is_active: true })
      .orderBy('start_date', 'desc')
      .select('project_id', 'name', 'description', 'village', 'province', 'project_type', 'start_date'),

    // Success stories: approved story entries where nobody shown has said no
    // or withdrawn consent. Only a photo marked public is shown with it.
    db.raw(`
      SELECT e.entry_id, e.entry_date, e.note, p.name AS project, p.village,
             (SELECT ph.photo_id FROM entry_photos ph
               WHERE ph.entry_id = e.entry_id AND ph.is_public
               ORDER BY ph.photo_id LIMIT 1) AS photo_id
      FROM field_entries e
      JOIN projects p ON p.project_id = e.project_id
      WHERE p.pillar_id = ? AND e.entry_type = 'story' AND e.review_status = 'approved'
        AND COALESCE(e.note, '') <> ''
        AND NOT EXISTS (SELECT 1 FROM consents c WHERE c.entry_id = e.entry_id
                          AND (NOT c.consent_given OR c.withdrawn_at IS NOT NULL))
      ORDER BY e.entry_date DESC
      LIMIT 3`, [pillar.pillar_id]).then((r) => r.rows),

    // Recent public photos from approved field entries for this pillar
    db('entry_photos as ph')
      .join('field_entries as e', 'e.entry_id', 'ph.entry_id')
      .join('projects as p', 'p.project_id', 'e.project_id')
      .where({ 'p.pillar_id': pillar.pillar_id, 'e.review_status': 'approved', 'ph.is_public': true })
      .orderBy('ph.photo_id', 'desc').limit(6)
      .select('ph.photo_id', 'p.name as project'),

    getResults(),
  ]);

  const businesses = slug === 'jobs' ? await getBusinesses() : [];
  return { pillar, projects, stories, photos, results, businesses };
}

async function getAbout() {
  if (preview()) return { board: sample().board, partners: sample().partners };
  const [board, partners] = await Promise.all([
    db('board_members').where({ is_active: true }).orderBy(['sort_order', 'member_id']),
    db('partners').where({ is_active: true }).orderBy(['sort_order', 'partner_id']),
  ]);
  return { board, partners };
}

async function getContacts() {
  if (preview()) return sample().contacts;
  return db('contact_people').where({ is_active: true }).orderBy(['sort_order', 'contact_id']);
}

// Latest year with allocations + every published document
async function getAccountability() {
  if (preview()) return sample().accountability;
  const [{ year } = {}] = await db('fund_allocations').max({ year: 'fiscal_year' });
  const rows = year ? await db('fund_allocations').where({ fiscal_year: year }).orderBy('allocation_id') : [];
  const total = rows.reduce((s, r) => s + Number(r.amount_usd), 0);
  const allocations = rows.map((r) => ({
    ...r,
    amount: Number(r.amount_usd),
    percent: total > 0 ? Math.round((Number(r.amount_usd) / total) * 100) : null,
  }));
  const documents = await db('documents').where({ is_published: true })
    .orderBy([{ column: 'doc_year', order: 'desc' }, 'doc_type', 'title'])
    .select('document_id', 'title', 'doc_type', 'doc_year', 'summary', 'file_path', 'size_kb');
  return {
    year: year || null,
    total,
    isEstimate: rows.some((r) => r.is_estimate),
    allocations,
    documents,
  };
}

// ---------- University project board ----------
async function getProblems() {
  if (preview()) return sample().problems;
  return db('university_problems as u')
    .join('pillars as p', 'p.pillar_id', 'u.pillar_id')
    .whereIn('u.status', ['open', 'filled'])
    .orderByRaw("u.status = 'open' DESC, u.apply_by NULLS LAST")
    .select('u.*', 'p.name as pillar', 'p.slug as pillar_slug');
}

async function getProblem(id) {
  if (preview()) return sample().problems.find((p) => p.problem_id === id) || null;
  return db('university_problems as u')
    .join('pillars as p', 'p.pillar_id', 'u.pillar_id')
    .where('u.problem_id', id).whereNot('u.status', 'closed')
    .first('u.*', 'p.name as pillar', 'p.slug as pillar_slug');
}

async function getRubric() {
  if (preview()) return sample().rubric;
  return db('rubric_criteria').orderBy(['sort_order', 'criterion_id']);
}

// The private progress page for an approved team (link is emailed to them)
async function getTeamByToken(token) {
  if (preview()) return token === 'preview' ? sample().team : null;
  if (!/^[a-f0-9]{40,64}$/.test(token)) return null;
  const team = await db('team_applications as a')
    .join('university_problems as u', 'u.problem_id', 'a.problem_id')
    .where({ 'a.access_token': token, 'a.status': 'approved' })
    .first('a.application_id', 'a.team_name', 'a.university', 'a.lead_name', 'u.title as problem', 'u.problem_id');
  if (!team) return null;
  team.milestones = await db('milestones').where({ application_id: team.application_id }).orderBy('seq');
  return team;
}

// Map pins: one per project with an approved entry, village level (public Impact map and its text list)
async function getMapPoints() {
  if (preview()) return require('./sample-data').mapPoints;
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
  return rows.rows.map((r) => ({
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
  }));
}

module.exports = {
  getMapPoints, getPillars, getPillarPage, getAbout, getContacts, getAccountability,
  getProblems, getProblem, getRubric, getTeamByToken,
};

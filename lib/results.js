// Public results are CALCULATED from approved field entries.
// Nobody types these numbers into a page (client requirement).
// Deriving the totals here keeps the donor-facing site and staff dashboard in
// sync, and prevents pending or rejected field reports from being presented as
// verified impact.
const db = require('../db/knex');

async function getResults() {
  const approved = () => db('field_entries as e')
    .join('projects as p', 'p.project_id', 'e.project_id')
    .where('e.review_status', 'approved');

  // A water station / home counts once it has at least one approved entry
  const [{ water }] = await approved().where('p.category', 'water').countDistinct({ water: 'p.project_id' });
  const [{ homes }] = await approved().where('p.category', 'housing').countDistinct({ homes: 'p.project_id' });

  const [{ students }] = await approved()
    .where('p.category', 'education')
    .where('e.entry_type', 'people_served')
    .sum({ students: 'e.people_served' });

  // Jobs = employees in each business's most recent approved monthly report
  const jobsRow = await db.raw(`
    SELECT COALESCE(SUM(employees), 0) AS jobs FROM (
      SELECT DISTINCT ON (e.project_id) e.employees
      FROM field_entries e
      JOIN projects p ON p.project_id = e.project_id
      WHERE e.review_status = 'approved' AND p.project_type = 'business'
        AND e.entry_type = 'business_metrics' AND e.employees IS NOT NULL
      ORDER BY e.project_id, e.entry_date DESC
    ) latest`);

  const [{ graduates }] = await approved().where('e.graduate_started_business', true).count({ graduates: '*' });
  const [{ asOf }] = await db('field_entries').where('review_status', 'approved').max({ asOf: 'reviewed_at' });

  return {
    waterStations: Number(water) || 0,
    homesRepaired: Number(homes) || 0,
    students: Number(students) || 0,
    jobs: Number(jobsRow.rows[0].jobs) || 0,
    graduateBusinesses: Number(graduates) || 0,
    asOf: asOf ? new Date(asOf) : null,
  };
}

// Each SRCA business with its latest numbers and progress to self-sustaining
async function getBusinesses() {
  const rows = await db.raw(`
    SELECT p.project_id, p.name, p.description, p.village, p.province, p.start_date, p.monthly_costs,
           latest.employees, latest.monthly_revenue, latest.entry_date AS last_report,
           COALESCE(grads.n, 0) AS graduates
    FROM projects p
    LEFT JOIN LATERAL (
      SELECT e.employees, e.monthly_revenue, e.entry_date
      FROM field_entries e
      WHERE e.project_id = p.project_id AND e.review_status = 'approved' AND e.entry_type = 'business_metrics'
      ORDER BY e.entry_date DESC LIMIT 1
    ) latest ON TRUE
    LEFT JOIN LATERAL (
      SELECT COUNT(*) AS n FROM field_entries g
      WHERE g.project_id = p.project_id AND g.review_status = 'approved' AND g.graduate_started_business
    ) grads ON TRUE
    WHERE p.project_type = 'business' AND p.is_active
    ORDER BY p.start_date`);
  return rows.rows.map((b) => {
    const costs = Number(b.monthly_costs) || 0;
    const revenue = Number(b.monthly_revenue) || 0;
    const progress = costs > 0 ? Math.min(100, Math.round((revenue / costs) * 100)) : null;
    return { ...b, progress, graduates: Number(b.graduates) };
  });
}

module.exports = { getResults, getBusinesses };

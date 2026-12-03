// Sample data for the newer public pages, used ONLY in preview mode.
// Mirrors the starting rows in db/migrations/001_public_site.sql.
const S = require('./sample-data');

const goals = {
  'basic-needs': ['Give every family we serve a water tank, washing sink and toilet at home', 'Repair and storm-proof homes for widows, the elderly and single parents', 'Provide food support to widows and single mothers with no other help', 'Use local Solomon Rise & Care crews for the building, so the work creates jobs too'],
  education: ['Pay school fees for children whose families cannot', 'Provide uniforms, books and supplies', 'Mentor students in their studies and faith', 'Open doors to further study through BYU Pathway Worldwide'],
  jobs: ['Start Solomon Rise & Care-owned businesses that hire local people', 'Teach real work skills on the job before anyone borrows to start a business', 'Help proven workers start their own businesses', 'Reach self-sustaining revenue so each business pays its own way'],
};
const taglines = {
  'basic-needs': 'Clean water, safe homes and food for families who need it most.',
  education: 'Keeping children in school, from nursery to Form 7.',
  jobs: 'A job first, then a business of their own, then jobs for others.',
};
const images = { 'basic-needs': '/img/tank-women.jpg', education: '/img/classroom.jpg', jobs: '/img/crew.jpg' };

const pillars = S.pillars.map((p) => ({ ...p, tagline: taglines[p.slug], goals: goals[p.slug], image: images[p.slug] }));

const stories = {
  'basic-needs': [{ entry_id: 1, entry_date: new Date('2026-04-02T12:00:00'), project: 'Home repair – Kukum (sample)', village: 'Kukum', photo_id: 1, note: 'Sample story: A widow and her four children moved into their new home. Before, rain came through the walls every night. Now the children sleep dry, and the house stands on posts above the floodwater.' }],
  education: [{ entry_id: 2, entry_date: new Date('2026-02-10T12:00:00'), project: 'School sponsorships – Honiara (sample)', village: 'Honiara', photo_id: null, note: 'Sample story: A Form 3 student had missed a whole term because her family could not pay fees. With fees, a uniform and books covered, she is back in class and wants to become a nurse.' }],
  jobs: [{ entry_id: 3, entry_date: new Date('2026-10-31T12:00:00'), project: 'Building & Water Crew (sample)', village: 'Honiara', photo_id: null, note: 'Sample story: A young man joined the building crew with no work experience. After a year building tanks and homes, he started his own carpentry business and has hired his cousin.' }],
};

function pillarPage(slug) {
  const pillar = pillars.find((p) => p.slug === slug);
  if (!pillar) return null;
  const projects = S.projects.filter((p) => p.pillar_id === pillar.pillar_id)
    .map((p) => ({ ...p, project_type: p.category === 'business' ? 'business' : 'project' }));
  return {
    pillar, projects, stories: stories[slug] || [],
    photos: slug === 'basic-needs' ? [{ photo_id: 1, project: 'Home repair – Kukum (sample)' }, { photo_id: 2, project: 'Home repair – Gizo (sample)' }] : [],
    results: S.results,
    businesses: slug === 'jobs' ? S.businesses : [],
  };
}

const board = [
  { member_id: 1, full_name: 'Corey Lindley', role: 'Co-founder', bio: 'Former CFO of Nu Skin and CFO and CEO of doTERRA. Began his career at Deloitte. Bachelor\'s in accounting and an MBA.' },
  { member_id: 2, full_name: 'Janis Lindley', role: 'Co-founder', bio: 'Founder of Bridle Up Hope Mapleton, an equine-therapy nonprofit. Served an 18-month mission in the Solomon Islands with Corey.' },
  { member_id: 3, full_name: 'Devin Lindley', role: 'Board member, finance', bio: 'CFO at Skill Struck. BS in Accounting from BYU and an MBA from Wharton, with experience in investment banking, private equity and venture investing.' },
];

const partners = [
  { partner_id: 1, name: 'The Church of Jesus Christ of Latter-day Saints', partner_type: 'church', status: 'active', url: 'https://www.churchofjesuschrist.org', description: 'Donates water tanks, and Solomon Rise & Care is an authorized provider of its P-13 education funds. Local leaders help find the families most in need.' },
  { partner_id: 2, name: 'Orchard Charities', partner_type: 'funder', status: 'active', url: null, description: 'Solomon Rise & Care\'s main funder to date.' },
  { partner_id: 3, name: 'BYU Pathway Worldwide', partner_type: 'university', status: 'active', url: 'https://www.byupathway.edu', description: 'Helps Solomon Rise & Care equip and mentor students for further study.' },
  { partner_id: 4, name: 'BYU Information Systems', partner_type: 'university', status: 'active', url: 'https://marriott.byu.edu/is/', description: 'Student teams built this website and field app (INTEX, fall 2026).' },
  { partner_id: 5, name: 'World Vision', partner_type: 'ngo', status: 'in_discussion', url: 'https://www.worldvision.org', description: 'Exploring the HER Project pilot: women making reusable sanitary pads, with menstrual health education for girls in Makira Province.' },
];

const contacts = [
  { contact_id: 1, full_name: 'Corey Lindley', role: 'Co-founder', helps_with: 'Donors, foundations and partnerships', email: 'solomonriseandcare@gmail.com', phone: null, location: 'Utah, USA' },
  { contact_id: 2, full_name: 'Solomon Rise & Care Honiara office', role: 'Local team', helps_with: 'Projects, field visits and families in the Solomon Islands', email: 'solomonriseandcare@gmail.com', phone: '+677 715 0132', location: 'Unit F, ACE Compound, Kukum Highway, Honiara' },
];

// Preview shows example amounts so the chart can be seen; the real database starts at 0
const alloc = [
  ['Water, sanitation & homes', 'Tanks, bathrooms, home repairs, food support', 46000],
  ['Education', 'School fees, uniforms, books, mentoring', 31000],
  ['Jobs & small business', 'Starting Solomon Rise & Care businesses and paying local staff', 15000],
  ['Running costs', 'Office, transport, accounting', 8000],
];
const allocTotal = alloc.reduce((s, a) => s + a[2], 0);
const accountability = {
  year: 2026, total: allocTotal, isEstimate: true,
  allocations: alloc.map(([category, note, amount], i) => ({ allocation_id: i + 1, category, note, amount, percent: Math.round((amount / allocTotal) * 100) })),
  documents: [
    { document_id: 1, title: '2026 impact snapshot', doc_type: 'annual_report', doc_year: 2026, summary: 'What Solomon Rise & Care did in its first full year, from Solomon Rise & Care program data (November 2026).', file_path: '/docs/srca-2026-impact-snapshot.pdf' },
    { document_id: 2, title: 'Governance summary', doc_type: 'governance', doc_year: 2026, summary: 'Legal status, board, how families are chosen and how money is approved.', file_path: '/docs/srca-governance-summary.pdf' },
    { document_id: 3, title: 'Consent and safeguarding policy', doc_type: 'policy', doc_year: 2026, summary: 'How we ask permission before sharing anyone\'s photo or story, including children.', file_path: '/docs/srca-consent-safeguarding-policy.pdf' },
    { document_id: 4, title: 'How we count results', doc_type: 'policy', doc_year: 2026, summary: 'Where every number on this website comes from.', file_path: '/docs/srca-how-we-count-results.pdf' },
  ],
};

const problems = [
  { problem_id: 1, title: 'Business plan for Solomon Rise & Care\'s poultry and garden pilot', pillar: 'Jobs & small business', pillar_slug: 'jobs', summary: 'Plan a 6-month farming pilot that sells chickens, pigs and crops in local markets and pays local workers.', details: 'Poultry demand in the Solomon Islands is high, and one supplier imports all the day-old chicks. Solomon Rise & Care wants to start a farming business it owns, hire community members, and break even within the pilot.\n\nDeliverables: market sizing for Honiara, a 12-month cash-flow forecast, a supply plan for chicks and feed, and a simple weekly tracking sheet the farm manager can fill in on a phone.', skills: 'Finance, operations, agriculture, Excel', funding_usd: 2000, apply_by: new Date('2027-02-15T12:00:00'), status: 'open' },
  { problem_id: 2, title: 'Location and forecast for a café / shave-ice shop', pillar: 'Jobs & small business', pillar_slug: 'jobs', summary: 'Help Solomon Rise & Care\'s women\'s team choose a site and build a forecast for its first retail pilot.', details: 'The Solomon Rise & Care women\'s team is looking for a location outside the hotels, such as Pematina Plaza or the port.\n\nDeliverables: a comparison of 3 sites, a break-even forecast, a starting menu with costs, and a hiring and training plan for 4 to 6 local staff.', skills: 'Marketing, finance, retail operations', funding_usd: 1500, apply_by: new Date('2027-02-15T12:00:00'), status: 'open' },
  { problem_id: 3, title: 'Water tank care guide in pictures', pillar: 'Basic needs', pillar_slug: 'basic-needs', summary: 'Create a picture-based guide so families can keep their tank, sink and toilet clean and working.', details: 'Solomon Rise & Care has built 105 water and sanitation stations serving 450+ people.\n\nDeliverables: a one-page picture guide that prints cleanly in one color, a short version in Pijin, and a 90-day visit checklist.', skills: 'Design, public health, Pijin', funding_usd: 1000, apply_by: new Date('2027-03-01T12:00:00'), status: 'open' },
  { problem_id: 4, title: 'Tracking school fees for 977 students', pillar: 'Education', pillar_slug: 'education', summary: 'Design a simple way to track fee payments, attendance and results for every sponsored student.', details: 'Staff need to know which fees are due, who is still attending, and how students are doing, without a laptop or steady internet.\n\nDeliverables: a data model, a phone mock-up, and a plan for a monthly report to donors.', skills: 'Information systems, database design, UX', funding_usd: 2500, apply_by: new Date('2027-03-01T12:00:00'), status: 'open' },
];

const rubric = [
  { criterion_id: 1, name: 'Fit with the need', description: 'The proposal solves the problem Solomon Rise & Care described, for the people Solomon Rise & Care serves.', max_points: 25 },
  { criterion_id: 2, name: 'Plan and feasibility', description: 'Clear steps, realistic timeline and milestones the team can actually deliver.', max_points: 25 },
  { criterion_id: 3, name: 'Team skills', description: 'The team has, or has a plan to get, the skills the problem needs.', max_points: 20 },
  { criterion_id: 4, name: 'Local fit', description: 'Works with Solomon Islands conditions: cost, slow or no internet, power, language and culture.', max_points: 20 },
  { criterion_id: 5, name: 'Handoff', description: 'Solomon Rise & Care staff can keep using the result after the team finishes.', max_points: 10 },
];

const team = {
  application_id: 1, team_name: 'Cougar Consulting (sample)', university: 'Brigham Young University', lead_name: 'Sample Student',
  problem: problems[0].title, problem_id: 1,
  milestones: [
    { milestone_id: 1, seq: 1, title: 'Market research and site visit plan', due_date: new Date('2027-03-15T12:00:00'), amount_usd: 500, status: 'released', report_text: 'Interviewed 3 feed suppliers and 2 market vendors by phone.', report_submitted_at: new Date('2027-03-14T12:00:00') },
    { milestone_id: 2, seq: 2, title: 'Cash-flow forecast', due_date: new Date('2027-04-15T12:00:00'), amount_usd: 750, status: 'upcoming', report_text: null },
    { milestone_id: 3, seq: 3, title: 'Final plan and tracking sheet handed to Solomon Rise & Care', due_date: new Date('2027-05-15T12:00:00'), amount_usd: 750, status: 'upcoming', report_text: null },
  ],
};

module.exports = { pillars, pillarPage, board, partners, contacts, accountability, problems, rubric, team };

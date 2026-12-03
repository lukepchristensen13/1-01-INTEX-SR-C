// Sample data used ONLY in preview mode (npm run preview), so you can see
// every screen before the database is connected. Nothing here is saved.
const d = (s) => new Date(s);

const pillars = [
  { pillar_id: 1, slug: 'basic-needs', name: 'Basic needs', summary: 'Clean water, washing stations and home repairs.' },
  { pillar_id: 2, slug: 'education', name: 'Education', summary: 'School fees, uniforms, books and mentoring.' },
  { pillar_id: 3, slug: 'jobs', name: 'Jobs & small business', summary: 'Solomon Rise & Care businesses that hire and train local people.' },
];

const results = { waterStations: 105, homesRepaired: 24, students: 977, jobs: 110, graduateBusinesses: 6, asOf: new Date() };

const businesses = [
  { project_id: 8, name: 'Building & Water Crew (sample)', description: 'Builds tanks, bathrooms and homes. Hires and trains local workers.', village: 'Honiara', province: 'Honiara', start_date: d('2025-11-01'), employees: 12, graduates: 1, progress: 80, last_report: d('2026-10-31') },
  { project_id: 9, name: 'Sewing & Craft Co-op (sample)', description: 'Women make and sell uniforms and crafts.', village: 'Auki', province: 'Malaita', start_date: d('2026-02-01'), employees: 6, graduates: 0, progress: 45, last_report: d('2026-10-31') },
];

const mapPoints = [
  { id: 1, name: 'Water tank – White River (sample)', category: 'water', type: 'project', place: 'White River, Honiara', lat: -9.43, lng: 159.91, lastUpdate: '2026-03-20', peopleServed: 7, photo: '/img/tank-kids.jpg' },
  { id: 2, name: 'Water tank – Auki (sample)', category: 'water', type: 'project', place: 'Auki, Malaita', lat: -8.77, lng: 160.70, lastUpdate: '2026-04-28', peopleServed: 9, photo: '/img/tank-women.jpg' },
  { id: 3, name: 'Water & bathroom – Tulagi (sample)', category: 'water', type: 'project', place: 'Tulagi, Central', lat: -9.10, lng: 160.15, lastUpdate: '2026-05-30', peopleServed: 6, photo: '/img/bathroom.jpg' },
  { id: 4, name: 'Home repair – Kukum (sample)', category: 'housing', type: 'project', place: 'Kukum, Honiara', lat: -9.43, lng: 159.98, lastUpdate: '2026-03-30', peopleServed: 5, photo: '/img/home-after.jpg' },
  { id: 5, name: 'Home repair – Gizo (sample)', category: 'housing', type: 'project', place: 'Gizo, Western', lat: -8.10, lng: 156.84, lastUpdate: '2026-07-15', peopleServed: 2, photo: '/img/elderly.jpg' },
  { id: 6, name: 'School sponsorships – Honiara (sample)', category: 'education', type: 'project', place: 'Honiara', lat: -9.44, lng: 159.96, lastUpdate: '2026-02-05', peopleServed: 48, photo: '/img/students.jpg' },
  { id: 7, name: 'School sponsorships – Kirakira (sample)', category: 'education', type: 'project', place: 'Kirakira, Makira-Ulawa', lat: -10.45, lng: 161.92, lastUpdate: '2026-02-07', peopleServed: 22, photo: '/img/classroom.jpg' },
  { id: 8, name: 'Building & Water Crew (sample)', category: 'business', type: 'business', place: 'Honiara', lat: -9.45, lng: 159.97, lastUpdate: '2026-10-31', peopleServed: 0, photo: '/img/crew.jpg' },
  { id: 9, name: 'Sewing & Craft Co-op (sample)', category: 'business', type: 'business', place: 'Auki, Malaita', lat: -8.78, lng: 160.71, lastUpdate: '2026-10-31', peopleServed: 0, photo: '/img/business-class.jpg' },
];

const fieldProjects = mapPoints.map((p) => ({ id: p.id, name: p.name, category: p.category, type: p.type, village: p.place.split(',')[0], province: '', pillar: '' }));

const myEntries = [
  { client_uuid: '11111111-1111-4111-8111-111111111111', project_id: 1, entry_type: 'visit', entry_date: '2026-11-28', review_status: 'approved', review_comment: null, people_served: 40, employees: null, hours_worked: null, monthly_revenue: null, graduate_started_business: false, note: null, version: 1, photo_count: 1, photos_received: 1, project: 'Water tank – White River (sample)' },
  { client_uuid: '22222222-2222-4222-8222-222222222222', project_id: 6, entry_type: 'people_served', entry_date: '2026-11-27', review_status: 'pending', review_comment: null, people_served: 12, employees: null, hours_worked: null, monthly_revenue: null, graduate_started_business: false, note: null, version: 1, photo_count: 0, photos_received: 0, project: 'School sponsorships – Honiara (sample)' },
  { client_uuid: '33333333-3333-4333-8333-333333333333', project_id: 4, entry_type: 'visit', entry_date: '2026-11-25', review_status: 'rejected', review_comment: 'Please check how many people live in the house.', people_served: 4, employees: null, hours_worked: null, monthly_revenue: null, graduate_started_business: false, note: 'New roof and door.', version: 1, photo_count: 2, photos_received: 2, project: 'Home repair – Kukum (sample)',
    preview_conflict: { entry_date: '2026-11-25', people_served: 7, employees: null, hours_worked: null, monthly_revenue: null, graduate_started_business: false, note: 'New roof and door. Office: family of 7 per church leader.' } },
];

const overdue = [
  { project_id: 3, name: 'Water & bathroom – Tulagi (sample)', village: 'Tulagi', last_visit: '2026-05-30' },
  { project_id: 1, name: 'Water tank – White River (sample)', village: 'White River', last_visit: '2026-03-20' },
];

const entries = [
  { entry_id: 10, entry_type: 'story', entry_date: d('2026-11-28'), people_served: null, employees: null, project: 'Home repair – Kukum (sample)', recorder: 'Mary K. (sample)', photos: 2, review_status: 'pending' },
  { entry_id: 11, entry_type: 'people_served', entry_date: d('2026-11-27'), people_served: 12, employees: null, project: 'School sponsorships – Honiara (sample)', recorder: 'John T. (sample)', photos: 0, review_status: 'pending' },
  { entry_id: 12, entry_type: 'business_metrics', entry_date: d('2026-11-26'), people_served: null, employees: 12, project: 'Building & Water Crew (sample)', recorder: 'John T. (sample)', photos: 1, review_status: 'pending' },
];

const entryDetail = {
  entry_id: 10, project: 'Home repair – Kukum (sample)', village: 'Kukum', province: 'Honiara', latitude: -9.43, longitude: 159.98,
  entry_type: 'story', entry_date: d('2026-11-28'), recorder: 'Mary K. (sample)', review_status: 'pending', review_comment: null,
  people_served: 5, employees: null, hours_worked: null, monthly_revenue: null, graduate_started_business: false,
  note: 'The family moved into their new home today. The mother said the children can finally sleep dry when it rains.',
};

const consents = [
  { consent_id: 1, person_name: '[First name]', consent_given: true, is_child: false, guardian_name: null, recorded_at: d('2026-11-28'), withdrawn_at: null },
  { consent_id: 2, person_name: '[Child first name]', consent_given: true, is_child: true, guardian_name: '[Guardian name]', recorded_at: d('2026-11-28'), withdrawn_at: null },
];

const staff = [{ user_id: 2, full_name: 'Solomon Rise & Care Admin' }, { user_id: 3, full_name: '[Editor name]' }];

const inquiries = [
  { inquiry_id: 1, created_at: d('2026-11-29'), full_name: 'Jane Smith (sample)', organization: 'Smith Family Foundation', email: 'jane@example.com', inquiry_type: 'funder', status: 'new', owner_name: null, overdue: false },
  { inquiry_id: 2, created_at: d('2026-11-20'), full_name: 'Dr. Alex Lee (sample)', organization: 'BYU Marriott School', email: 'alex@example.edu', inquiry_type: 'university', status: 'new', owner_name: null, overdue: true },
  { inquiry_id: 3, created_at: d('2026-11-15'), full_name: 'Sam Rivera (sample)', organization: null, email: 'sam@example.com', inquiry_type: 'donor', status: 'in_conversation', owner_name: 'Solomon Rise & Care Admin', overdue: false },
];

const inquiryDetail = {
  inquiry_id: 1, full_name: 'Jane Smith (sample)', inquiry_type: 'funder', status: 'new', created_at: d('2026-11-29'),
  email: 'jane@example.com', phone: '+1 801 555 0100', organization: 'Smith Family Foundation – Program Officer', country: 'Utah, USA',
  newsletter_opt_in: true, source_page: '/contact?type=funder', owner_user_id: null,
  message: 'Our foundation funds clean-water projects in the Pacific. Could you share your last annual report and the cost of one water station?',
};

const projects = mapPoints.map((p, i) => ({
  project_id: p.id, name: p.name, pillar: p.category === 'education' ? 'Education' : p.category === 'business' ? 'Jobs & small business' : 'Basic needs',
  pillar_id: p.category === 'education' ? 2 : p.category === 'business' ? 3 : 1, category: p.category,
  village: p.place.split(',')[0], province: (p.place.split(', ')[1] || ''), latitude: p.lat, longitude: p.lng,
  start_date: d('2026-01-01'), monthly_costs: p.type === 'business' ? 10000 : null, description: '', is_active: i !== 4 || true,
}));

const users = [
  { user_id: 2, full_name: 'Solomon Rise & Care Admin', email: 'admin@srca.org', role: 'admin', is_active: true, mfa_enabled: true },
  { user_id: 3, full_name: 'Mary K. (sample)', email: 'mary@srca.org', role: 'field', is_active: true, mfa_enabled: false },
  { user_id: 4, full_name: '[Editor name]', email: 'editor@srca.org', role: 'editor', is_active: true, mfa_enabled: false },
];

module.exports = {
  pillars, results, businesses, mapPoints, fieldProjects, myEntries, overdue,
  entries, entryDetail, consents, staff, inquiries, inquiryDetail, projects, users,
};

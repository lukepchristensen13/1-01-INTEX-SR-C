// PREVIEW MODE: shows every screen with sample data, no database needed.
// Start with:  npm run preview
// Any login works. Nothing you submit is saved.
const express = require('express');
const S = require('../lib/sample-data');

const router = express.Router();
const ADMIN = { id: 2, name: 'Preview Admin', role: 'admin', mfa: true };
const STATUSES = { new: 'New', contacted: 'Contacted', in_conversation: 'In conversation', partner: 'Partner/Donor', closed: 'Closed' };
const TYPES = { donor: 'Individual donor', funder: 'Foundation or funder', university: 'University', business: 'Business or NGO', volunteer: 'Volunteer or mentor', other: 'Other' };

// ---------- Public pages that normally read the database ----------
router.get('/', (req, res) => res.render('home', { title: 'Home', results: S.results, businesses: S.businesses, contacts: require('../lib/sample-site').contacts }));
// /our-work, /about, /accountability, /get-involved and /university use lib/site-data.js,
// which returns sample data in preview mode, so they need no routes here.
router.get('/businesses', (req, res) => res.render('businesses', { title: 'Our businesses', businesses: S.businesses, results: S.results }));
router.get('/contact', (req, res) => res.render('contact', { title: 'Contact us', pillars: S.pillars, contacts: require('../lib/sample-site').contacts, types: TYPES, values: { inquiry_type: TYPES[req.query.type] ? req.query.type : '' }, errors: [], sent: req.query.sent === '1', options: require('../lib/inquiry-options') }));
router.post('/contact', (req, res) => res.redirect('/contact?sent=1'));
router.get('/photos/:id', (req, res) => res.redirect(Number(req.params.id) % 2 ? '/img/home-after.jpg' : '/img/elderly.jpg'));

// Any email/password logs you in as an admin
router.post('/login', (req, res) => {
  req.session.user = ADMIN;
  res.redirect('/admin');
});

// ---------- Field app API ----------
const PREVIEW_OFFICERS = new Map();
// Any email logs in. Each email is a different sample officer, so "Switch person" can be tried.
router.post('/api/field/login', (req, res) => {
  const email = String(req.body.email || 'mary@example.org').trim().toLowerCase();
  const first = email.split('@')[0].replace(/[^a-z]/g, ' ').trim().split(' ')[0] || 'mary';
  const name = `${first[0].toUpperCase()}${first.slice(1)} (sample)`;
  const id = 1000 + [...email].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9000, 7);
  req.session.user = { id, name, role: 'field' };
  PREVIEW_OFFICERS.set(`preview-${id}`, req.session.user);
  res.json({ user: req.session.user, token: `preview-${id}` });
});
router.post('/api/field/logout', (req, res) => res.json({ ok: true }));
router.get('/api/field/me', (req, res) => {
  const user = PREVIEW_OFFICERS.get(req.get('X-Field-Token')) || req.session.user;
  return user ? res.json({ user }) : res.status(401).json({ error: 'Please log in.' });
});
router.get('/api/field/projects', (req, res) => res.json(S.fieldProjects));
router.get('/api/field/my-entries', (req, res) => res.json(S.myEntries));
router.get('/api/field/overdue', (req, res) => res.json(S.overdue));
router.post('/api/field/entries', (req, res) => res.status(201).json({ ok: true, entry_id: 0, version: 1, photos_received: [], preview: true }));
router.post('/api/field/entries/:uuid/photos', (req, res) => res.status(201).json({ ok: true, photo_id: 0, preview: true }));
router.post('/api/field/entries/:uuid/audio', (req, res) => res.status(201).json({ ok: true, audio_id: 0, preview: true }));
// Preview: fixing the sample "Home repair" report shows the two-versions screen, as if the office changed it too
router.put('/api/field/entries/:uuid', (req, res) => {
  const e = S.myEntries.find((m) => m.client_uuid === req.params.uuid);
  if (e && e.preview_conflict && Number(req.body.base_version) < 2) {
    return res.status(409).json({ conflict: true, server: { ...e.preview_conflict, version: 2, updated_by: 'Preview Admin' } });
  }
  res.json({ ok: true, version: (Number(req.body.base_version) || 1) + 1, preview: true });
});
router.get('/api/map/points', (req, res) => res.json(S.mapPoints));

// ---------- Admin site ----------
router.use('/admin', (req, res, next) => {
  req.session.user = req.session.user && req.session.user.role !== 'field' ? req.session.user : ADMIN;
  Object.assign(res.locals, { user: req.session.user, statuses: STATUSES, canEdit: true, isAdmin: true, mfaOn: true });
  if (req.method === 'POST') {
    req.session.flash = 'Preview mode: changes are not saved.';
    return res.redirect(req.get('referer') || '/admin');
  }
  next();
});
router.get('/admin', (req, res) => res.render('admin/dashboard', { title: 'Dashboard', pending: 3, openInq: 3, overdue: 1, results: S.results, recentEntries: S.entries }));
router.get('/admin/entries', (req, res) => {
  const status = ['pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : 'pending';
  res.render('admin/entries', { title: 'Field entries', entries: status === 'pending' ? S.entries : [], status, checks: new Map() });
});
router.get('/admin/entries/:id', (req, res) => res.render('admin/entry', { title: 'Entry', entry: S.entryDetail, photos: [{ photo_id: 1, is_public: true }, { photo_id: 2, is_public: true }], consents: S.consents, audio: [], money: require('../lib/money'), transcripts: { enabled: false }, photoCheck: { peopleCheck: false },
  checks: [{ level: 'warn', text: 'People served: 60. Other reports for this project usually say about 6. Check for a typo.' }, { level: 'info', text: 'Photo 2 looks blurry.' }] }));
router.get('/admin/inquiries', async (req, res) => {
  const pillarNames = ['Water & sanitation', 'Education', 'Basic needs'];
  const allInquiries = S.inquiries.map((row, index) => ({
    ...row,
    pillar_names: pillarNames[index] || '',
    pillar_id: index + 1,
    owner_user_id: row.owner_name ? 2 : null,
  }));
  const q = req.query;
  let inquiries = allInquiries;
  if (TYPES[q.type]) inquiries = inquiries.filter((row) => row.inquiry_type === q.type);
  if (STATUSES[q.status]) inquiries = inquiries.filter((row) => row.status === q.status);
  if (q.owner) inquiries = inquiries.filter((row) => String(row.owner_user_id || '') === String(q.owner));
  if (q.pillar) inquiries = inquiries.filter((row) => String(row.pillar_id) === String(q.pillar));
  if (q.q) {
    const term = String(q.q).toLowerCase();
    inquiries = inquiries.filter((row) => [row.full_name, row.email, row.organization].some((value) => String(value || '').toLowerCase().includes(term)));
  }
  const requestedId = parseInt(q.selected, 10) || (inquiries[0] && inquiries[0].inquiry_id);
  const selectedRow = inquiries.find((row) => row.inquiry_id === requestedId) || null;
  let selectedInquiry = null;
  let selectedNotes = [];
  let selectedPillars = [];
  let others = [];
  if (selectedRow) {
    selectedInquiry = selectedRow.inquiry_id === S.inquiryDetail.inquiry_id
      ? { ...selectedRow, ...S.inquiryDetail }
      : { ...selectedRow, country: 'Not provided', phone: '', source_page: 'Preview data', message: 'No preview message is available for this inquiry.' };
    selectedPillars = selectedRow.pillar_names ? [selectedRow.pillar_names] : [];
    if (selectedRow.inquiry_id === S.inquiryDetail.inquiry_id) {
      selectedNotes = [{ full_name: 'Solomon Rise & Care Admin', created_at: new Date(), note: 'Sent the annual report. Follow up next week.' }];
    }
    others = allInquiries.filter((row) => row.email.toLowerCase() === selectedRow.email.toLowerCase() && row.inquiry_id !== selectedRow.inquiry_id);
  }
  res.render('admin/inquiries', {
    title: 'Inquiries & partners', inquiries, staff: S.staff, pillars: S.pillars,
    types: Object.keys(TYPES), q,
    metrics: {
      open_count: allInquiries.filter((row) => row.status !== 'closed').length,
      overdue_count: allInquiries.filter((row) => row.overdue).length,
      conversation_count: allInquiries.filter((row) => row.status === 'in_conversation').length,
      relationship_count: allInquiries.filter((row) => row.status === 'partner').length,
    },
    selectedInquiry, selectedNotes, selectedPillars, others,
    triage: selectedInquiry ? await previewTriage(selectedInquiry) : null,
    triageAccuracy: { type: { reviewed: 12, agreed: 11 }, pillars: { reviewed: 12, agreed: 9 }, value: { reviewed: 12, agreed: 10 }, spam: { reviewed: 12, agreed: 12 }, owner: { reviewed: 9, agreed: 7 } },
    support: ['funding'], contacts: [], options: require('../lib/inquiry-options'), triageStatus: require('../lib/triage').status(),
  });
});
// Preview: run real triage (rules, plus the AI model if it loads) on the sample inquiry
async function previewTriage(inq) {
  const r = await require('../lib/triage').analyze(inq);
  const owner = S.staff[0] || null;
  return {
    suggested_type: r.type, likely_value: r.value, is_spam: r.isSpam, method: r.method,
    suggested_owner_id: owner ? owner.user_id : null, owner_name: owner ? owner.full_name : null,
    pillars: S.pillars.filter((p) => r.pillars.includes(p.slug)).map((p) => ({ pillar_id: p.pillar_id, name: p.name })),
    reasons: r.reasons.concat(owner ? `${owner.full_name} has the fewest open inquiries` : []).join('\n'), decisions: {},
  };
}
router.get('/admin/inquiries/:id', (req, res) => res.render('admin/inquiry', {
  title: 'Inquiry', inquiry: S.inquiryDetail, staff: S.staff, pillars: ['Basic needs'], pillarOptions: S.pillars, others: [],
  notes: [{ full_name: 'Solomon Rise & Care Admin', created_at: new Date(), note: 'Sent the annual report. Follow up next week.' }],
}));
router.get('/admin/projects', (req, res) => res.render('admin/projects', { title: 'Projects & businesses', projects: S.projects, pillars: S.pillars }));
router.get('/admin/users', (req, res) => res.render('admin/users', { title: 'Staff accounts', users: S.users, error: null }));
router.get('/admin/mfa', (req, res) => res.render('admin/mfa', { title: 'Two-step login', enabled: false, secret: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP', url: '#', error: null }));

module.exports = router;

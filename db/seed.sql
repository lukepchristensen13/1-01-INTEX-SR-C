-- ============================================================
-- Solomon Rise & Care starter data. Run AFTER schema.sql.
-- Everything marked (sample) is example data so the site and map have
-- something to show. Replace it with Solomon Rise & Care's real projects.
-- The admin login is NOT created here: the app creates it on first start
-- from ADMIN_EMAIL / ADMIN_PASSWORD in your .env file.
-- ============================================================

INSERT INTO pillars (slug, name, summary) VALUES
 ('basic-needs', 'Basic needs',          'Clean water tanks, washing stations and home repairs for widows, the elderly and single parents.'),
 ('education',   'Education',            'School fees, uniforms, books and mentoring from nursery to Form 7.'),
 ('jobs',        'Jobs & small business','Solomon Rise & Care businesses that hire local people, so they can learn to run a business of their own.');

-- A placeholder field officer so sample entries have a "recorded by".
-- This account cannot log in (inactive, no real password).
INSERT INTO users (full_name, email, password_hash, role, is_active)
VALUES ('Sample Field Officer', 'sample.field@srca.invalid', 'disabled', 'field', FALSE);

-- Locations are village/town level only (rounded) to protect families.
INSERT INTO projects (pillar_id, project_type, category, name, description, village, province, latitude, longitude, start_date, monthly_costs) VALUES
 (1,'project','water',    'Water tank – White River (sample)', '5,000-litre rain tank and washing station.', 'White River', 'Honiara',   -9.43, 159.91, '2026-03-01', NULL),
 (1,'project','water',    'Water tank – Auki (sample)',        '5,000-litre rain tank and washing station.', 'Auki',        'Malaita',   -8.77, 160.70, '2026-04-10', NULL),
 (1,'project','water',    'Water & bathroom – Tulagi (sample)','Tank, washing sink and a new bathroom block.','Tulagi',     'Central',   -9.10, 160.15, '2026-05-02', NULL),
 (1,'project','housing',  'Home repair – Kukum (sample)',      'New home for a widow and her family.',        'Kukum',       'Honiara',   -9.43, 159.98, '2026-02-15', NULL),
 (1,'project','housing',  'Home repair – Gizo (sample)',       'Roof and wall repairs for an elderly couple.','Gizo',        'Western',   -8.10, 156.84, '2026-06-20', NULL),
 (2,'project','education','School sponsorships – Honiara (sample)','Fees, uniforms and books.',               'Honiara',     'Honiara',   -9.44, 159.96, '2026-01-20', NULL),
 (2,'project','education','School sponsorships – Kirakira (sample)','Fees, uniforms and books.',              'Kirakira',    'Makira-Ulawa',-10.45, 161.92,'2026-01-20', NULL),
 (3,'business','business','Building & Water Crew (sample)',    'Builds tanks, bathrooms and homes. Hires and trains local workers.', 'Honiara', 'Honiara', -9.44, 159.97, '2025-11-01', 30000),
 (3,'business','business','Sewing & Craft Co-op (sample)',     'Women make and sell uniforms and crafts.',    'Auki',        'Malaita',   -8.77, 160.71, '2026-02-01', 8000);

-- Sample approved entries (so the home page numbers and map are not empty)
INSERT INTO field_entries (client_uuid, project_id, entry_type, entry_date, latitude, longitude, people_served, employees, hours_worked, monthly_revenue, graduate_started_business, note, recorded_by, review_status, reviewed_at) VALUES
 (gen_random_uuid(), 1, 'visit',            '2026-03-20', -9.43, 159.91, 7,   NULL, NULL, NULL, FALSE, 'Tank installed and filled after first rain.', 1, 'approved', now()),
 (gen_random_uuid(), 2, 'visit',            '2026-04-28', -8.77, 160.70, 9,   NULL, NULL, NULL, FALSE, 'Tank and sink finished.',                     1, 'approved', now()),
 (gen_random_uuid(), 3, 'visit',            '2026-05-30', -9.10, 160.15, 6,   NULL, NULL, NULL, FALSE, 'Bathroom block complete.',                    1, 'approved', now()),
 (gen_random_uuid(), 4, 'visit',            '2026-03-30', -9.43, 159.98, 5,   NULL, NULL, NULL, FALSE, 'House finished and handed over.',             1, 'approved', now()),
 (gen_random_uuid(), 5, 'visit',            '2026-07-15', -8.10, 156.84, 2,   NULL, NULL, NULL, FALSE, 'Roof replaced.',                              1, 'approved', now()),
 (gen_random_uuid(), 6, 'people_served',    '2026-02-05', -9.44, 159.96, 48,  NULL, NULL, NULL, FALSE, 'Term 1 fees paid.',                           1, 'approved', now()),
 (gen_random_uuid(), 7, 'people_served',    '2026-02-07', -10.45,161.92, 22,  NULL, NULL, NULL, FALSE, 'Term 1 fees paid.',                           1, 'approved', now()),
 (gen_random_uuid(), 8, 'business_metrics', '2026-10-31', -9.44, 159.97, NULL, 12,  1920, 24000, TRUE,  'One worker left to start his own carpentry business.', 1, 'approved', now()),
 (gen_random_uuid(), 9, 'business_metrics', '2026-10-31', -8.77, 160.71, NULL, 6,   720,  3600,  FALSE, 'New uniform order from a school.',           1, 'approved', now()),
 (gen_random_uuid(), 6, 'story',            '2026-09-12', -9.44, 159.96, NULL, NULL, NULL, NULL, FALSE, 'Sample pending entry waiting for review.',    1, 'pending',  NULL);

-- ============================================================
-- Starting content (only inserted if missing)
-- ============================================================

UPDATE pillars SET
  tagline = 'Clean water, safe homes and food for families who need it most.',
  goals   = E'Give every family we serve a water tank, washing sink and toilet at home\nRepair and storm-proof homes for widows, the elderly and single parents\nProvide food support to widows and single mothers with no other help\nUse local Solomon Rise & Care crews for the building, so the work creates jobs too',
  image   = '/img/tank-women.jpg'
WHERE slug = 'basic-needs' AND tagline IS NULL;

UPDATE pillars SET
  tagline = 'Keeping children in school, from nursery to Form 7.',
  goals   = E'Pay school fees for children whose families cannot\nProvide uniforms, books and supplies\nMentor students in their studies and faith\nOpen doors to further study through BYU Pathway Worldwide',
  image   = '/img/classroom.jpg'
WHERE slug = 'education' AND tagline IS NULL;

UPDATE pillars SET
  tagline = 'A job first, then a business of their own, then jobs for others.',
  goals   = E'Start Solomon Rise & Care-owned businesses that hire local people\nTeach real work skills on the job before anyone borrows to start a business\nHelp proven workers start their own businesses\nReach self-sustaining revenue so each business pays its own way',
  image   = '/img/crew.jpg'
WHERE slug = 'jobs' AND tagline IS NULL;

INSERT INTO board_members (full_name, role, bio, sort_order) VALUES
 ('Corey Lindley', 'Co-founder', 'Former CFO of Nu Skin and CFO and CEO of doTERRA. Began his career at Deloitte. Bachelor''s in accounting and an MBA.', 1),
 ('Janis Lindley', 'Co-founder', 'Founder of Bridle Up Hope Mapleton, an equine-therapy nonprofit. Served an 18-month mission in the Solomon Islands with Corey.', 2),
 ('Devin Lindley', 'Board member, finance', 'CFO at Skill Struck. BS in Accounting from BYU and an MBA from Wharton, with experience in investment banking, private equity and venture investing.', 3)
ON CONFLICT (full_name) DO NOTHING;

INSERT INTO partners (name, partner_type, description, url, status, sort_order) VALUES
 ('The Church of Jesus Christ of Latter-day Saints', 'church', 'Donates water tanks, and Solomon Rise & Care is an authorized provider of its P-13 education funds. Local leaders help find the families most in need.', 'https://www.churchofjesuschrist.org', 'active', 1),
 ('Orchard Charities', 'funder', 'Solomon Rise & Care''s main funder to date.', NULL, 'active', 2),
 ('BYU Pathway Worldwide', 'university', 'Helps Solomon Rise & Care equip and mentor students for further study.', 'https://www.byupathway.edu', 'active', 3),
 ('BYU Information Systems', 'university', 'Student teams built this website and field app (INTEX, fall 2026).', 'https://marriott.byu.edu/is/', 'active', 4),
 ('World Vision', 'ngo', 'Exploring the HER Project pilot: women making reusable sanitary pads, with menstrual health education for girls in Makira Province.', 'https://www.worldvision.org', 'in_discussion', 5)
ON CONFLICT (name) DO NOTHING;

INSERT INTO contact_people (full_name, role, helps_with, email, phone, location, sort_order)
SELECT * FROM (VALUES
 ('Corey Lindley', 'Co-founder', 'Donors, foundations and partnerships', 'solomonriseandcare@gmail.com', NULL, 'Utah, USA', 1),
 ('Solomon Rise & Care Honiara office', 'Local team', 'Projects, field visits and families in the Solomon Islands', 'solomonriseandcare@gmail.com', '+677 715 0132', 'Unit F, ACE Compound, Kukum Highway, Honiara', 2)
) v(full_name, role, helps_with, email, phone, location, sort_order)
WHERE NOT EXISTS (SELECT 1 FROM contact_people);

-- Estimates until Solomon Rise & Care's 2026 accounts close; staff replace them in Admin > Public info.
INSERT INTO fund_allocations (fiscal_year, category, pillar_id, amount_usd, is_estimate, note) VALUES
 (2026, 'Water, sanitation & homes', (SELECT pillar_id FROM pillars WHERE slug='basic-needs'), 0, TRUE, 'Tanks, bathrooms, home repairs, food support'),
 (2026, 'Education',                 (SELECT pillar_id FROM pillars WHERE slug='education'),   0, TRUE, 'School fees, uniforms, books, mentoring'),
 (2026, 'Jobs & small business',     (SELECT pillar_id FROM pillars WHERE slug='jobs'),        0, TRUE, 'Starting Solomon Rise & Care businesses and paying local staff'),
 (2026, 'Running costs',             NULL,                                                       0, TRUE, 'Office, transport, accounting')
ON CONFLICT (fiscal_year, category) DO NOTHING;

INSERT INTO documents (title, doc_type, doc_year, summary, file_path, size_kb) VALUES
 ('2026 impact snapshot', 'annual_report', 2026, 'What Solomon Rise & Care did in its first full year, from Solomon Rise & Care program data (November 2026).', '/docs/srca-2026-impact-snapshot.pdf', 84),
 ('Governance summary', 'governance', 2026, 'Legal status, board, how families are chosen and how money is approved.', '/docs/srca-governance-summary.pdf', 84),
 ('Consent and safeguarding policy', 'policy', 2026, 'How we ask permission before sharing anyone''s photo or story, including children.', '/docs/srca-consent-safeguarding-policy.pdf', 84),
 ('How we count results', 'policy', 2026, 'Where every number on this website comes from.', '/docs/srca-how-we-count-results.pdf', 84)
ON CONFLICT (title) DO NOTHING;

INSERT INTO rubric_criteria (name, description, max_points, sort_order) VALUES
 ('Fit with the need', 'The proposal solves the problem Solomon Rise & Care described, for the people Solomon Rise & Care serves.', 25, 1),
 ('Plan and feasibility', 'Clear steps, realistic timeline and milestones the team can actually deliver.', 25, 2),
 ('Team skills', 'The team has, or has a plan to get, the skills the problem needs.', 20, 3),
 ('Local fit', 'Works with Solomon Islands conditions: cost, slow or no internet, power, language and culture.', 20, 4),
 ('Handoff', 'Solomon Rise & Care staff can keep using the result after the team finishes.', 10, 5)
ON CONFLICT (name) DO NOTHING;

INSERT INTO university_problems (title, pillar_id, summary, details, skills, funding_usd, apply_by, status) VALUES
 ('Business plan for Solomon Rise & Care''s poultry and garden pilot',
  (SELECT pillar_id FROM pillars WHERE slug='jobs'),
  'Plan a 6-month farming pilot that sells chickens, pigs and crops in local markets and pays local workers.',
  E'Poultry demand in the Solomon Islands is high, and one supplier imports all the day-old chicks. Solomon Rise & Care wants to start a farming business it owns, hire community members, and break even within the pilot.\n\nDeliverables: market sizing for Honiara, a 12-month cash-flow forecast, a supply plan for chicks and feed, and a simple weekly tracking sheet the farm manager can fill in on a phone.',
  'Finance, operations, agriculture, Excel', 2000, '2027-02-15', 'open'),
 ('Location and forecast for a café / shave-ice shop',
  (SELECT pillar_id FROM pillars WHERE slug='jobs'),
  'Help Solomon Rise & Care''s women''s team choose a site and build a forecast for its first retail pilot.',
  E'The Solomon Rise & Care women''s team is looking for a location outside the hotels, such as Pematina Plaza or the port. Rent quotes are coming in.\n\nDeliverables: a comparison of 3 sites (foot traffic, rent, risks), a break-even forecast, a starting menu with costs, and a hiring and training plan for 4 to 6 local staff.',
  'Marketing, finance, retail operations', 1500, '2027-02-15', 'open'),
 ('Water tank care guide in pictures',
  (SELECT pillar_id FROM pillars WHERE slug='basic-needs'),
  'Create a picture-based guide so families can keep their tank, sink and toilet clean and working.',
  E'Solomon Rise & Care has built 105 water and sanitation stations serving 450+ people. Each one needs simple care: cleaning gutters, checking taps, keeping the water safe.\n\nDeliverables: a one-page picture guide that prints cleanly in one color, a short version in Pijin, and a 90-day visit checklist field staff can use in the Solomon Rise & Care field app.',
  'Design, public health, Pijin', 1000, '2027-03-01', 'open'),
 ('Tracking school fees for 977 students',
  (SELECT pillar_id FROM pillars WHERE slug='education'),
  'Design a simple way to track fee payments, attendance and results for every sponsored student.',
  E'Solomon Rise & Care keeps 977 children and youth in school by paying fees from nursery to Form 7. Staff need to know which fees are due, who is still attending, and how students are doing, without a laptop or steady internet.\n\nDeliverables: a data model, a mock-up that works on a low-cost Android phone, and a plan for a monthly report to donors.',
  'Information systems, database design, UX', 2500, '2027-03-01', 'open')
ON CONFLICT (title) DO NOTHING;

-- Sample success stories so each pillar page has one to show (marked "sample").
-- Real stories come from the field app and only appear after staff approve them.
INSERT INTO field_entries (client_uuid, project_id, entry_type, entry_date, latitude, longitude, note, recorded_by, review_status, reviewed_at)
SELECT gen_random_uuid(), p.project_id, 'story', v.d::date, p.latitude, p.longitude, v.note,
       (SELECT MIN(user_id) FROM users), 'approved', now()
FROM (VALUES
  ('Home repair – Kukum (sample)', '2026-04-02', 'Sample story: A widow and her four children moved into their new home. Before, rain came through the walls every night. Now the children sleep dry, and the house stands on posts above the floodwater.'),
  ('School sponsorships – Honiara (sample)', '2026-02-10', 'Sample story: A Form 3 student had missed a whole term because her family could not pay fees. With fees, a uniform and books covered, she is back in class and wants to become a nurse.'),
  ('Building & Water Crew (sample)', '2026-10-31', 'Sample story: A young man joined the building crew with no work experience. After a year building tanks and homes, he started his own carpentry business and has hired his cousin.')
) v(project, d, note)
JOIN projects p ON p.name = v.project
WHERE NOT EXISTS (SELECT 1 FROM field_entries f WHERE f.entry_type = 'story' AND f.note = v.note);

INSERT INTO consents (entry_id, person_name, consent_given, is_child, guardian_name)
SELECT f.entry_id, 'Sample person', TRUE, FALSE, NULL
FROM field_entries f
WHERE f.note LIKE 'Sample story:%'
  AND NOT EXISTS (SELECT 1 FROM consents c WHERE c.entry_id = f.entry_id);

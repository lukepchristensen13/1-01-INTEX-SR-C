-- ============================================================
-- Migration 001: public site, university board, audit log
-- Adds tables to an EXISTING database without deleting any data.
-- Safe to run more than once (everything uses IF NOT EXISTS / ON CONFLICT).
--
-- Run it with:   npm run db:migrate
-- or in pgAdmin: open this file in the Query Tool on the srca database, press F5.
--
-- Fresh installs don't need this file: db/schema.sql + db/seed.sql already
-- contain the same tables and rows. Keep the three files in sync.
-- ============================================================

-- ---------- Pillar pages (one page per pillar) ----------
ALTER TABLE pillars ADD COLUMN IF NOT EXISTS tagline VARCHAR(160);
ALTER TABLE pillars ADD COLUMN IF NOT EXISTS goals   TEXT;          -- one goal per line
ALTER TABLE pillars ADD COLUMN IF NOT EXISTS image   VARCHAR(200);  -- hero photo path

-- ---------- About page: board and partners ----------
CREATE TABLE IF NOT EXISTS board_members (
  member_id   SERIAL PRIMARY KEY,
  full_name   VARCHAR(120) NOT NULL UNIQUE,
  role        VARCHAR(120) NOT NULL,
  bio         VARCHAR(600),
  sort_order  INT NOT NULL DEFAULT 0,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS partners (
  partner_id    SERIAL PRIMARY KEY,
  name          VARCHAR(160) NOT NULL UNIQUE,
  partner_type  VARCHAR(20) NOT NULL CHECK (partner_type IN ('church','funder','university','ngo','business')),
  description   VARCHAR(400) NOT NULL,
  url           VARCHAR(300),
  status        VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active','in_discussion')),
  sort_order    INT NOT NULL DEFAULT 0,
  is_active     BOOLEAN NOT NULL DEFAULT TRUE
);

-- ---------- Contact page: named contact people ----------
CREATE TABLE IF NOT EXISTS contact_people (
  contact_id  SERIAL PRIMARY KEY,
  full_name   VARCHAR(120) NOT NULL,
  role        VARCHAR(120) NOT NULL,
  helps_with  VARCHAR(200) NOT NULL,
  email       VARCHAR(160),
  phone       VARCHAR(40),
  location    VARCHAR(120),
  sort_order  INT NOT NULL DEFAULT 0,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE
);

-- ---------- Accountability: where the money goes ----------
CREATE TABLE IF NOT EXISTS fund_allocations (
  allocation_id  SERIAL PRIMARY KEY,
  fiscal_year    INT NOT NULL CHECK (fiscal_year BETWEEN 2025 AND 2100),
  category       VARCHAR(60) NOT NULL,
  pillar_id      INT REFERENCES pillars(pillar_id),     -- NULL = running costs
  amount_usd     NUMERIC(12,2) NOT NULL CHECK (amount_usd >= 0),
  is_estimate    BOOLEAN NOT NULL DEFAULT TRUE,          -- TRUE until the year's accounts are final
  note           VARCHAR(200),
  UNIQUE (fiscal_year, category)
);

-- ---------- Accountability: reports and governance documents ----------
-- A document is either a file shipped with the site (file_path, e.g. /docs/x.pdf)
-- or a PDF uploaded by staff (stored in the database, like photos).
CREATE TABLE IF NOT EXISTS documents (
  document_id  SERIAL PRIMARY KEY,
  title        VARCHAR(160) NOT NULL,
  doc_type     VARCHAR(20) NOT NULL CHECK (doc_type IN ('annual_report','donor_report','governance','policy')),
  doc_year     INT,
  summary      VARCHAR(300),
  file_path    VARCHAR(200),
  data         BYTEA,
  size_kb      INT,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (file_path IS NOT NULL OR data IS NOT NULL),
  UNIQUE (title)
);

-- ---------- University project board ----------
CREATE TABLE IF NOT EXISTS university_problems (
  problem_id    SERIAL PRIMARY KEY,
  title         VARCHAR(160) NOT NULL UNIQUE,
  pillar_id     INT NOT NULL REFERENCES pillars(pillar_id),
  summary       VARCHAR(300) NOT NULL,
  details       TEXT NOT NULL,
  skills        VARCHAR(200),
  funding_usd   NUMERIC(10,2) NOT NULL CHECK (funding_usd >= 0),
  apply_by      DATE,
  status        VARCHAR(10) NOT NULL DEFAULT 'open' CHECK (status IN ('open','filled','closed')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rubric_criteria (
  criterion_id  SERIAL PRIMARY KEY,
  name          VARCHAR(80) NOT NULL UNIQUE,
  description   VARCHAR(300) NOT NULL,
  max_points    INT NOT NULL CHECK (max_points > 0),
  sort_order    INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS team_applications (
  application_id   SERIAL PRIMARY KEY,
  problem_id       INT NOT NULL REFERENCES university_problems(problem_id),
  team_name        VARCHAR(120) NOT NULL,
  university       VARCHAR(160) NOT NULL,
  program          VARCHAR(160) NOT NULL,
  lead_name        VARCHAR(120) NOT NULL,
  lead_email       VARCHAR(160) NOT NULL,
  team_size        INT NOT NULL CHECK (team_size BETWEEN 1 AND 12),
  faculty_advisor  VARCHAR(120),
  proposal         TEXT NOT NULL,
  consent_to_contact BOOLEAN NOT NULL CHECK (consent_to_contact = TRUE),
  status           VARCHAR(15) NOT NULL DEFAULT 'submitted'
                   CHECK (status IN ('submitted','approved','declined')),
  access_token     VARCHAR(64) UNIQUE,            -- private link for the team's progress page (set on approval)
  decided_by       INT REFERENCES users(user_id),
  decided_at       TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_applications_problem ON team_applications(problem_id);

-- One score per reviewer per criterion
CREATE TABLE IF NOT EXISTS application_scores (
  score_id        SERIAL PRIMARY KEY,
  application_id  INT NOT NULL REFERENCES team_applications(application_id) ON DELETE CASCADE,
  criterion_id    INT NOT NULL REFERENCES rubric_criteria(criterion_id),
  reviewer_id     INT NOT NULL REFERENCES users(user_id),
  points          INT NOT NULL CHECK (points >= 0),
  comment         VARCHAR(300),
  scored_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (application_id, criterion_id, reviewer_id)
);

-- Funding is released one milestone at a time, after that milestone's progress report
CREATE TABLE IF NOT EXISTS milestones (
  milestone_id     SERIAL PRIMARY KEY,
  application_id   INT NOT NULL REFERENCES team_applications(application_id) ON DELETE CASCADE,
  seq              INT NOT NULL CHECK (seq > 0),
  title            VARCHAR(120) NOT NULL,
  due_date         DATE NOT NULL,
  amount_usd       NUMERIC(10,2) NOT NULL CHECK (amount_usd >= 0),
  status           VARCHAR(20) NOT NULL DEFAULT 'upcoming'
                   CHECK (status IN ('upcoming','report_submitted','released')),
  report_text      TEXT,
  report_submitted_at TIMESTAMPTZ,
  released_by      INT REFERENCES users(user_id),
  released_at      TIMESTAMPTZ,
  UNIQUE (application_id, seq),
  CHECK (status = 'upcoming' OR report_text IS NOT NULL)
);

-- ---------- Audit log: who changed or exported what ----------
CREATE TABLE IF NOT EXISTS audit_log (
  audit_id     BIGSERIAL PRIMARY KEY,
  user_id      INT REFERENCES users(user_id) ON DELETE SET NULL,
  user_label   VARCHAR(180),                 -- name/email at the time, kept even if the user is deleted
  action       VARCHAR(60) NOT NULL,         -- e.g. 'login', 'login_failed', 'export', 'update'
  method       VARCHAR(8),
  path         VARCHAR(300),
  details      JSONB,                        -- safe fields only; passwords and codes are never stored
  status_code  INT,
  ip           VARCHAR(64),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_log(user_id);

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

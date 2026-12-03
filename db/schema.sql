-- ============================================================
-- SRCA database schema (PostgreSQL)
-- How to run in pgAdmin 4:
--   1. Right-click Databases > Create > Database... name it "srca"
--   2. Select the srca database > Tools > Query Tool
--   3. Open this file, press Execute (F5)
--   4. Then do the same with db/seed.sql
-- Safe to re-run: it drops and recreates every table.
-- ============================================================

DROP TABLE IF EXISTS email_outbox, content_versions, triage_reviews, inquiry_triage_pillars, inquiry_triage, inquiry_contacts, inquiry_support_types,
  audit_log, milestones, application_scores, team_applications,
  rubric_criteria, university_problems, documents, fund_allocations, contact_people,
  partners, board_members,
  inquiry_notes, inquiry_pillars, inquiries,
  field_tokens, entry_audio, consents, entry_photos, field_entries, projects, pillars, users, "session" CASCADE;

-- ---------- Staff accounts ----------
CREATE TABLE users (
  user_id        SERIAL PRIMARY KEY,
  full_name      VARCHAR(120) NOT NULL,
  email          VARCHAR(160) NOT NULL UNIQUE,
  password_hash  VARCHAR(100) NOT NULL,
  role           VARCHAR(10)  NOT NULL DEFAULT 'field'
                 CHECK (role IN ('admin','editor','viewer','field')),
  is_active      BOOLEAN NOT NULL DEFAULT TRUE,
  mfa_secret     VARCHAR(64),                 -- authenticator-app key (MFA)
  mfa_enabled    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- The three pillars ----------
-- One sign-in per field officer per phone (several officers can share a phone).
-- Only a hash is stored; the token itself stays on the phone.
CREATE TABLE field_tokens (
  token_id      SERIAL PRIMARY KEY,
  user_id       INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  token_hash    CHAR(64) NOT NULL UNIQUE,
  device_label  VARCHAR(120),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at  TIMESTAMPTZ,
  revoked_at    TIMESTAMPTZ
);
CREATE INDEX field_tokens_user_idx ON field_tokens (user_id);

CREATE TABLE pillars (
  pillar_id    SERIAL PRIMARY KEY,
  slug         VARCHAR(30)  NOT NULL UNIQUE,
  name         VARCHAR(60)  NOT NULL,
  summary      VARCHAR(300) NOT NULL
);

-- ---------- Projects and SRCA businesses ----------
-- project_type 'business' = an SRCA small business (job-creation pillar)
CREATE TABLE projects (
  project_id    SERIAL PRIMARY KEY,
  pillar_id     INT NOT NULL REFERENCES pillars(pillar_id),
  project_type  VARCHAR(10) NOT NULL DEFAULT 'project' CHECK (project_type IN ('project','business')),
  category      VARCHAR(20) NOT NULL CHECK (category IN ('water','housing','education','business','humanitarian')),
  name          VARCHAR(120) NOT NULL,
  description   TEXT,
  village       VARCHAR(80),
  province      VARCHAR(60),
  -- Stored at village level only (rounded to ~1 km) to protect families' privacy
  latitude      NUMERIC(8,5),
  longitude     NUMERIC(8,5),
  start_date    DATE,
  monthly_costs NUMERIC(12,2),            -- businesses only: used for "progress to self-sustaining"
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- Field entries from the Android field app ----------
CREATE TABLE field_entries (
  entry_id        SERIAL PRIMARY KEY,
  client_uuid     UUID NOT NULL UNIQUE,     -- made on the phone; stops duplicates when syncing
  project_id      INT NOT NULL REFERENCES projects(project_id),
  entry_type      VARCHAR(20) NOT NULL CHECK (entry_type IN ('visit','people_served','business_metrics','story')),
  entry_date      DATE NOT NULL,
  latitude        NUMERIC(8,5),
  longitude       NUMERIC(8,5),
  people_served   INT CHECK (people_served >= 0),
  employees       INT CHECK (employees >= 0),
  hours_worked    INT CHECK (hours_worked >= 0),
  monthly_revenue NUMERIC(12,2) CHECK (monthly_revenue >= 0),
  graduate_started_business BOOLEAN NOT NULL DEFAULT FALSE,
  note            TEXT,
  recorded_by     INT NOT NULL REFERENCES users(user_id),
  review_status   VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending','approved','rejected')),
  review_comment  VARCHAR(300),
  reviewed_by     INT REFERENCES users(user_id),
  reviewed_at     TIMESTAMPTZ,
  version         INT NOT NULL DEFAULT 1,     -- +1 on every change; spots edit conflicts
  photo_count     INT NOT NULL DEFAULT 0,     -- photos the phone will send (they arrive one by one)
  audio_count     INT NOT NULL DEFAULT 0,     -- voice clips the phone will send (same way as photos)
  updated_by      INT REFERENCES users(user_id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_entries_status ON field_entries(review_status);
CREATE INDEX idx_entries_project ON field_entries(project_id);

-- Photos are stored in the database (compressed on the phone to ~150 KB),
-- so nothing is lost when Elastic Beanstalk replaces a server.
CREATE TABLE entry_photos (
  photo_id    SERIAL PRIMARY KEY,
  entry_id    INT NOT NULL REFERENCES field_entries(entry_id) ON DELETE CASCADE,
  client_photo_id UUID UNIQUE,                 -- made on the phone; a photo sent twice is saved once
  mime_type   VARCHAR(30) NOT NULL DEFAULT 'image/jpeg',
  data        BYTEA NOT NULL,
  is_public   BOOLEAN NOT NULL DEFAULT TRUE,   -- set FALSE when consent is withdrawn
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Checks made on the server (lib/photo-check.js), used by the reviewer checks
  officer_said_person BOOLEAN,                 -- the officer's answer on the phone (NULL for older reports)
  check_status   VARCHAR(10) NOT NULL DEFAULT 'pending',  -- pending | working | done | failed
  check_attempts INT NOT NULL DEFAULT 0,
  check_error    VARCHAR(300),
  checked_at     TIMESTAMPTZ,
  check_model    VARCHAR(80),
  phash          CHAR(16),                     -- photo fingerprint: spots the same photo sent twice
  brightness     INT,                          -- 0 (black) to 255 (white)
  sharpness      REAL,                         -- low = blurry
  person_score   REAL,                         -- how sure the AI is that a person is in it (0-1)
  ai_person_flag BOOLEAN NOT NULL DEFAULT false, -- AI saw a person the officer didn't mention: kept private
  ai_reviewed_by INT REFERENCES users(user_id),
  ai_reviewed_at TIMESTAMPTZ
);
CREATE INDEX entry_photos_check_idx ON entry_photos (photo_id) WHERE check_status = 'pending';

-- Voice notes and spoken consent recorded on the phone. Staff-only, never public.
CREATE TABLE entry_audio (
  audio_id        SERIAL PRIMARY KEY,
  entry_id        INT NOT NULL REFERENCES field_entries(entry_id) ON DELETE CASCADE,
  client_audio_id UUID UNIQUE,                 -- made on the phone; a clip sent twice is saved once
  kind            VARCHAR(10) NOT NULL CHECK (kind IN ('note', 'consent')),
  person_name     VARCHAR(120),                -- for spoken consent: who said yes
  seconds         INT,
  mime_type       VARCHAR(60) NOT NULL,
  data            BYTEA NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- AI transcript made on this server (lib/transcribe.js); staff can correct it
  transcript           TEXT,
  transcript_status    VARCHAR(10) NOT NULL DEFAULT 'pending',  -- pending | working | done | failed
  transcript_attempts  INT NOT NULL DEFAULT 0,
  transcript_model     VARCHAR(80),
  transcript_error     VARCHAR(300),
  transcribed_at       TIMESTAMPTZ,
  transcript_edited_by INT REFERENCES users(user_id)
);
CREATE INDEX entry_audio_entry_idx ON entry_audio (entry_id);
CREATE INDEX entry_audio_waiting_idx ON entry_audio (audio_id) WHERE transcript_status = 'pending';

-- One row per person shown in an entry's photos or story
CREATE TABLE consents (
  consent_id     SERIAL PRIMARY KEY,
  entry_id       INT NOT NULL REFERENCES field_entries(entry_id) ON DELETE CASCADE,
  person_name    VARCHAR(120) NOT NULL,
  consent_given  BOOLEAN NOT NULL,
  is_child       BOOLEAN NOT NULL DEFAULT FALSE,
  guardian_name  VARCHAR(120),
  recorded_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  withdrawn_at   TIMESTAMPTZ,
  CHECK (is_child = FALSE OR guardian_name IS NOT NULL)
);

-- ---------- Inquiries (lite CRM) ----------
CREATE TABLE inquiries (
  inquiry_id      SERIAL PRIMARY KEY,
  inquiry_type    VARCHAR(20) NOT NULL CHECK (inquiry_type IN ('donor','funder','university','business','volunteer','other')),
  full_name       VARCHAR(120) NOT NULL,
  email           VARCHAR(160) NOT NULL,
  phone           VARCHAR(40),
  organization    VARCHAR(160),
  country         VARCHAR(80) NOT NULL,
  message         TEXT NOT NULL,
  newsletter_opt_in  BOOLEAN NOT NULL DEFAULT FALSE,
  consent_to_contact BOOLEAN NOT NULL CHECK (consent_to_contact = TRUE),
  source_page     VARCHAR(200),
  status          VARCHAR(20) NOT NULL DEFAULT 'new'
                  CHECK (status IN ('new','contacted','in_conversation','partner','closed')),
  owner_user_id   INT REFERENCES users(user_id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_inquiries_email ON inquiries(lower(email));

CREATE TABLE inquiry_pillars (
  inquiry_id  INT NOT NULL REFERENCES inquiries(inquiry_id) ON DELETE CASCADE,
  pillar_id   INT NOT NULL REFERENCES pillars(pillar_id),
  PRIMARY KEY (inquiry_id, pillar_id)
);

CREATE TABLE inquiry_notes (
  note_id     SERIAL PRIMARY KEY,
  inquiry_id  INT NOT NULL REFERENCES inquiries(inquiry_id) ON DELETE CASCADE,
  user_id     INT NOT NULL REFERENCES users(user_id),
  note        TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- Login sessions (used by express-session) ----------
-- Kept in Postgres so logins keep working when AWS runs more than one server.
CREATE TABLE "session" (
  "sid"    VARCHAR NOT NULL PRIMARY KEY,
  "sess"   JSON NOT NULL,
  "expire" TIMESTAMP(6) NOT NULL
);
CREATE INDEX "IDX_session_expire" ON "session" ("expire");

-- ============================================================
-- Public site, university board and audit log
-- (same as db/migrations/001_public_site.sql; keep in sync)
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

-- ---------- Inquiry form fields + AI triage (same as migration 006) ----------
-- ---------- New inquiry form fields ----------
-- Giving range: donors and funders only. University and program: universities only.
ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS giving_range VARCHAR(20)
  CHECK (giving_range IN ('under_1000','1000_4999','5000_9999','10000_24999','25000_plus'));
ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS university_program VARCHAR(160);

-- Type of support (multi-select): one row per choice, so it stays normalized like inquiry_pillars
CREATE TABLE IF NOT EXISTS inquiry_support_types (
  inquiry_id    INT NOT NULL REFERENCES inquiries(inquiry_id) ON DELETE CASCADE,
  support_type  VARCHAR(20) NOT NULL
                CHECK (support_type IN ('funding','student_projects','mentoring','expertise','in_kind')),
  PRIMARY KEY (inquiry_id, support_type)
);

-- Extra people on a CRM record (e.g. a foundation's program officer and their finance contact)
CREATE TABLE IF NOT EXISTS inquiry_contacts (
  contact_id   SERIAL PRIMARY KEY,
  inquiry_id   INT NOT NULL REFERENCES inquiries(inquiry_id) ON DELETE CASCADE,
  full_name    VARCHAR(120) NOT NULL,
  email        VARCHAR(160),
  phone        VARCHAR(40),
  role         VARCHAR(120),
  added_by     INT REFERENCES users(user_id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_inquiry_contacts_inquiry ON inquiry_contacts(inquiry_id);

-- ---------- AI triage ----------
-- What triage suggested for each inquiry (one row per inquiry). Suggestions only: staff decide.
CREATE TABLE IF NOT EXISTS inquiry_triage (
  inquiry_id          INT PRIMARY KEY REFERENCES inquiries(inquiry_id) ON DELETE CASCADE,
  suggested_type      VARCHAR(20) NOT NULL
                      CHECK (suggested_type IN ('donor','funder','university','business','volunteer','other')),
  likely_value        VARCHAR(10) NOT NULL CHECK (likely_value IN ('high','medium','low')),
  is_spam             BOOLEAN NOT NULL DEFAULT FALSE,
  spam_score          NUMERIC(4,2) NOT NULL DEFAULT 0,
  suggested_owner_id  INT REFERENCES users(user_id) ON DELETE SET NULL,
  confidence          NUMERIC(4,2),
  reasons             TEXT,           -- short explanation shown to staff
  method              VARCHAR(20) NOT NULL CHECK (method IN ('ai+rules','rules')),
  model               VARCHAR(80),    -- which AI model, when one was used
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Suggested pillars (many per inquiry)
CREATE TABLE IF NOT EXISTS inquiry_triage_pillars (
  inquiry_id  INT NOT NULL REFERENCES inquiry_triage(inquiry_id) ON DELETE CASCADE,
  pillar_id   INT NOT NULL REFERENCES pillars(pillar_id),
  PRIMARY KEY (inquiry_id, pillar_id)
);

-- Every staff decision next to the suggestion: this is how triage accuracy is measured
CREATE TABLE IF NOT EXISTS triage_reviews (
  review_id   SERIAL PRIMARY KEY,
  inquiry_id  INT NOT NULL REFERENCES inquiries(inquiry_id) ON DELETE CASCADE,
  field       VARCHAR(10) NOT NULL CHECK (field IN ('type','pillars','value','spam','owner')),
  suggested   VARCHAR(60) NOT NULL,
  chosen      VARCHAR(60) NOT NULL,
  agreed      BOOLEAN NOT NULL,
  user_id     INT REFERENCES users(user_id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_triage_reviews_inquiry ON triage_reviews(inquiry_id, field);

-- ---------- Drafts and version history (same as migration 007) ----------
--
-- Each row is one proposed change to one row of a content table.
--   draft      saved by staff, not on the website yet
--   published  copied into the live table by an editor/admin; "previous" keeps the row as it was before
--   discarded  thrown away
-- "data" and "previous" hold a snapshot of the row as JSON, because the snapshot can come from any of the
-- content tables (pillars, partners, documents, projects, ...).
CREATE TABLE IF NOT EXISTS content_versions (
  version_id    SERIAL PRIMARY KEY,
  table_name    VARCHAR(40) NOT NULL CHECK (table_name IN
                ('pillars','board_members','partners','contact_people','fund_allocations','documents','projects')),
  row_id        INT,            -- NULL for a new row until it is published
  action        VARCHAR(10) NOT NULL CHECK (action IN ('create','update','delete')),
  data          JSONB NOT NULL,
  previous      JSONB,
  status        VARCHAR(12) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','discarded')),
  created_by    INT REFERENCES users(user_id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_by  INT REFERENCES users(user_id) ON DELETE SET NULL,
  published_at  TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_content_versions_row ON content_versions(table_name, row_id, status);
-- At most one open draft per existing row
CREATE UNIQUE INDEX IF NOT EXISTS idx_content_versions_one_draft
  ON content_versions(table_name, row_id) WHERE status = 'draft' AND row_id IS NOT NULL;

-- ---------- Email outbox (same as migration 008) ----------
--
-- Emails are queued here first, then sent in the background with retries, so a slow or
-- failing email service can never lose an inquiry or slow down the contact form.
CREATE TABLE IF NOT EXISTS email_outbox (
  email_id     SERIAL PRIMARY KEY,
  inquiry_id   INT REFERENCES inquiries(inquiry_id) ON DELETE CASCADE,
  kind         VARCHAR(20) NOT NULL CHECK (kind IN ('new_inquiry','assigned')),
  to_email     VARCHAR(160) NOT NULL,
  subject      VARCHAR(200) NOT NULL,
  body_text    TEXT NOT NULL,
  status       VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed','skipped')),
  tries        INT NOT NULL DEFAULT 0,
  last_error   VARCHAR(300),
  message_id   VARCHAR(200),           -- the email service's ID once sent
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at      TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_email_outbox_pending ON email_outbox(status, created_at);
CREATE INDEX IF NOT EXISTS idx_email_outbox_inquiry ON email_outbox(inquiry_id);

-- ============================================================
-- SRCA database schema (PostgreSQL)
-- How to run in pgAdmin 4:
--   1. Right-click Databases > Create > Database... name it "srca"
--   2. Select the srca database > Tools > Query Tool
--   3. Open this file, press Execute (F5)
--   4. Then do the same with db/seed.sql
-- Safe to re-run: it drops and recreates every table.
-- ============================================================

DROP TABLE IF EXISTS inquiry_notes, inquiry_pillars, inquiries,
  consents, entry_photos, field_entries, projects, pillars, users, "session" CASCADE;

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
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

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

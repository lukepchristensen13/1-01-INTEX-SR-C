-- 006: AI inquiry triage + the inquiry form fields from the brief.
-- Run once with: npm run db:migrate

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

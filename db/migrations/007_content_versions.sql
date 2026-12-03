-- 007: Drafts, publishing and version history for website content
-- (Public info tables and Projects & businesses). Run once with: npm run db:migrate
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

-- Photo checks made on the SRCA server (lib/photo-check.js) and used by the reviewer checks
-- (lib/review-checks.js). Safe to run more than once; keeps all data.
ALTER TABLE entry_photos ADD COLUMN IF NOT EXISTS officer_said_person BOOLEAN;           -- the officer's answer on the phone (NULL for older reports)
ALTER TABLE entry_photos ADD COLUMN IF NOT EXISTS check_status   VARCHAR(10) NOT NULL DEFAULT 'pending'; -- pending | working | done | failed
ALTER TABLE entry_photos ADD COLUMN IF NOT EXISTS check_attempts INT NOT NULL DEFAULT 0;
ALTER TABLE entry_photos ADD COLUMN IF NOT EXISTS check_error    VARCHAR(300);
ALTER TABLE entry_photos ADD COLUMN IF NOT EXISTS checked_at     TIMESTAMPTZ;
ALTER TABLE entry_photos ADD COLUMN IF NOT EXISTS check_model    VARCHAR(80);
ALTER TABLE entry_photos ADD COLUMN IF NOT EXISTS phash          CHAR(16);              -- photo fingerprint: spots the same photo sent twice
ALTER TABLE entry_photos ADD COLUMN IF NOT EXISTS brightness     INT;                   -- 0 (black) to 255 (white)
ALTER TABLE entry_photos ADD COLUMN IF NOT EXISTS sharpness      REAL;                  -- low = blurry
ALTER TABLE entry_photos ADD COLUMN IF NOT EXISTS person_score   REAL;                  -- how sure the AI is that a person is in it (0-1)
ALTER TABLE entry_photos ADD COLUMN IF NOT EXISTS ai_person_flag BOOLEAN NOT NULL DEFAULT false; -- AI saw a person the officer didn't mention
ALTER TABLE entry_photos ADD COLUMN IF NOT EXISTS ai_reviewed_by INT REFERENCES users(user_id);
ALTER TABLE entry_photos ADD COLUMN IF NOT EXISTS ai_reviewed_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS entry_photos_check_idx ON entry_photos (photo_id) WHERE check_status = 'pending';

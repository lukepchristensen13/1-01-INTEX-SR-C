-- AI transcripts of voice recordings, made on the SRCA server (lib/transcribe.js).
-- Safe to run more than once; keeps all data.
ALTER TABLE entry_audio ADD COLUMN IF NOT EXISTS transcript           TEXT;
ALTER TABLE entry_audio ADD COLUMN IF NOT EXISTS transcript_status    VARCHAR(10) NOT NULL DEFAULT 'pending'; -- pending | working | done | failed
ALTER TABLE entry_audio ADD COLUMN IF NOT EXISTS transcript_attempts  INT NOT NULL DEFAULT 0;
ALTER TABLE entry_audio ADD COLUMN IF NOT EXISTS transcript_model     VARCHAR(80);
ALTER TABLE entry_audio ADD COLUMN IF NOT EXISTS transcript_error     VARCHAR(300);
ALTER TABLE entry_audio ADD COLUMN IF NOT EXISTS transcribed_at       TIMESTAMPTZ;
ALTER TABLE entry_audio ADD COLUMN IF NOT EXISTS transcript_edited_by INT REFERENCES users(user_id); -- staff who corrected the AI draft
CREATE INDEX IF NOT EXISTS entry_audio_waiting_idx ON entry_audio (audio_id) WHERE transcript_status = 'pending';

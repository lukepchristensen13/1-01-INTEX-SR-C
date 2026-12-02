-- Field app extras (December 2026). Safe to run more than once; keeps all data.
--  * field_tokens: one sign-in per officer per phone, so several officers can share
--    one phone and each report is credited to the person who recorded it.
--  * entry_audio: voice notes and spoken consent recorded on the phone (never public).

CREATE TABLE IF NOT EXISTS field_tokens (
  token_id      SERIAL PRIMARY KEY,
  user_id       INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  token_hash    CHAR(64) NOT NULL UNIQUE,          -- SHA-256 of the token; the token itself stays on the phone
  device_label  VARCHAR(120),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at  TIMESTAMPTZ,
  revoked_at    TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS field_tokens_user_idx ON field_tokens (user_id);

CREATE TABLE IF NOT EXISTS entry_audio (
  audio_id        SERIAL PRIMARY KEY,
  entry_id        INT NOT NULL REFERENCES field_entries(entry_id) ON DELETE CASCADE,
  client_audio_id UUID UNIQUE,                     -- made on the phone; a clip sent twice is saved once
  kind            VARCHAR(10) NOT NULL CHECK (kind IN ('note', 'consent')),
  person_name     VARCHAR(120),                    -- for spoken consent: who said yes
  seconds         INT,
  mime_type       VARCHAR(60) NOT NULL,
  data            BYTEA NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS entry_audio_entry_idx ON entry_audio (entry_id);

ALTER TABLE field_entries ADD COLUMN IF NOT EXISTS audio_count INT NOT NULL DEFAULT 0;

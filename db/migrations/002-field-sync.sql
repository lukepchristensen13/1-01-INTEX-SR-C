-- ============================================================
-- Field app: resumable photo uploads + edit conflicts
-- Run ONCE on the existing database (pgAdmin > srca > Query Tool > F5).
-- Safe to run again: every change checks first.
-- A new database built from db/schema.sql already has these columns.
-- ============================================================

-- Every change to an entry adds 1, so the phone can tell when the office
-- changed the same entry it is editing (then it shows "two versions, pick one").
ALTER TABLE field_entries ADD COLUMN IF NOT EXISTS version INT NOT NULL DEFAULT 1;

-- How many photos the phone said it would send, so staff can see
-- "2 of 3 photos received" while the rest are still on their way.
ALTER TABLE field_entries ADD COLUMN IF NOT EXISTS photo_count INT NOT NULL DEFAULT 0;

-- Who changed the entry last (field officer or office staff)
ALTER TABLE field_entries ADD COLUMN IF NOT EXISTS updated_by INT REFERENCES users(user_id);

-- Each photo gets its own id from the phone, so a photo sent twice is saved once
ALTER TABLE entry_photos ADD COLUMN IF NOT EXISTS client_photo_id UUID UNIQUE;

-- Entries that already exist: count the photos they have
UPDATE field_entries e SET photo_count = sub.n
FROM (SELECT entry_id, COUNT(*) AS n FROM entry_photos GROUP BY entry_id) sub
WHERE sub.entry_id = e.entry_id AND e.photo_count = 0;

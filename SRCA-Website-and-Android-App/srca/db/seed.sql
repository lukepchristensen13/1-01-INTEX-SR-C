-- ============================================================
-- SRCA starter data. Run AFTER schema.sql.
-- Everything marked (sample) is example data so the site and map have
-- something to show. Replace it with SRCA's real projects.
-- The admin login is NOT created here: the app creates it on first start
-- from ADMIN_EMAIL / ADMIN_PASSWORD in your .env file.
-- ============================================================

INSERT INTO pillars (slug, name, summary) VALUES
 ('basic-needs', 'Basic needs',          'Clean water tanks, washing stations and home repairs for widows, the elderly and single parents.'),
 ('education',   'Education',            'School fees, uniforms, books and mentoring from nursery to Form 7.'),
 ('jobs',        'Jobs & small business','SRCA businesses that hire local people, so they can learn to run a business of their own.');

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

-- Replace the legacy public acronym in existing site content with the full organization name.
-- This updates only text fields rendered in public content and related project pages.

UPDATE pillars SET
  name = replace(name, 'SRCA', 'Solomon Rise & Care'),
  summary = replace(summary, 'SRCA', 'Solomon Rise & Care'),
  tagline = replace(tagline, 'SRCA', 'Solomon Rise & Care'),
  goals = replace(goals, 'SRCA', 'Solomon Rise & Care')
WHERE name LIKE '%SRCA%' OR summary LIKE '%SRCA%' OR tagline LIKE '%SRCA%' OR goals LIKE '%SRCA%';

UPDATE projects SET
  name = replace(name, 'SRCA', 'Solomon Rise & Care'),
  description = replace(description, 'SRCA', 'Solomon Rise & Care')
WHERE name LIKE '%SRCA%' OR description LIKE '%SRCA%';

UPDATE field_entries SET note = replace(note, 'SRCA', 'Solomon Rise & Care')
WHERE note LIKE '%SRCA%';

UPDATE board_members SET
  full_name = replace(full_name, 'SRCA', 'Solomon Rise & Care'),
  role = replace(role, 'SRCA', 'Solomon Rise & Care'),
  bio = replace(bio, 'SRCA', 'Solomon Rise & Care')
WHERE full_name LIKE '%SRCA%' OR role LIKE '%SRCA%' OR bio LIKE '%SRCA%';

UPDATE partners SET
  name = replace(name, 'SRCA', 'Solomon Rise & Care'),
  description = replace(description, 'SRCA', 'Solomon Rise & Care')
WHERE name LIKE '%SRCA%' OR description LIKE '%SRCA%';

UPDATE contact_people SET
  full_name = replace(full_name, 'SRCA', 'Solomon Rise & Care'),
  role = replace(role, 'SRCA', 'Solomon Rise & Care'),
  helps_with = replace(helps_with, 'SRCA', 'Solomon Rise & Care')
WHERE full_name LIKE '%SRCA%' OR role LIKE '%SRCA%' OR helps_with LIKE '%SRCA%';

UPDATE fund_allocations SET
  category = replace(category, 'SRCA', 'Solomon Rise & Care'),
  note = replace(note, 'SRCA', 'Solomon Rise & Care')
WHERE category LIKE '%SRCA%' OR note LIKE '%SRCA%';

UPDATE documents SET
  title = replace(title, 'SRCA', 'Solomon Rise & Care'),
  summary = replace(summary, 'SRCA', 'Solomon Rise & Care')
WHERE title LIKE '%SRCA%' OR summary LIKE '%SRCA%';

UPDATE university_problems SET
  title = replace(title, 'SRCA', 'Solomon Rise & Care'),
  summary = replace(summary, 'SRCA', 'Solomon Rise & Care'),
  details = replace(details, 'SRCA', 'Solomon Rise & Care'),
  skills = replace(skills, 'SRCA', 'Solomon Rise & Care')
WHERE title LIKE '%SRCA%' OR summary LIKE '%SRCA%' OR details LIKE '%SRCA%' OR skills LIKE '%SRCA%';

UPDATE rubric_criteria SET
  name = replace(name, 'SRCA', 'Solomon Rise & Care'),
  description = replace(description, 'SRCA', 'Solomon Rise & Care')
WHERE name LIKE '%SRCA%' OR description LIKE '%SRCA%';

UPDATE milestones SET
  title = replace(title, 'SRCA', 'Solomon Rise & Care'),
  report_text = replace(report_text, 'SRCA', 'Solomon Rise & Care')
WHERE title LIKE '%SRCA%' OR report_text LIKE '%SRCA%';

UPDATE users SET full_name = 'Solomon Rise & Care Admin'
WHERE full_name = 'SRCA Admin';

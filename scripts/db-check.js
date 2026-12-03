// Run with:  npm run db:check
// Tells you whether the app can reach your database and whether the tables exist.
const db = require('../db/knex');

(async () => {
  try {
    const r = await db.raw('select current_database() as db, version() as v');
    console.log('Connected to database:', r.rows[0].db);
    const tables = ['users', 'pillars', 'projects', 'field_entries', 'entry_photos', 'consents', 'inquiries',
      'board_members', 'partners', 'contact_people', 'fund_allocations', 'documents',
      'university_problems', 'rubric_criteria', 'team_applications', 'application_scores', 'milestones', 'audit_log',
      'field_tokens', 'entry_audio', 'inquiry_support_types', 'inquiry_contacts', 'inquiry_triage', 'inquiry_triage_pillars', 'triage_reviews', 'content_versions', 'email_outbox'];
    for (const t of tables) {
      const exists = await db.schema.hasTable(t);
      console.log(`  ${exists ? 'OK     ' : 'MISSING'}  ${t}`);
    }
    // Columns added for the field app (photo resume, "two versions" screen, voice notes)
    const cols = [['field_entries', 'version'], ['field_entries', 'photo_count'], ['field_entries', 'updated_by'], ['entry_photos', 'client_photo_id'], ['field_entries', 'audio_count'], ['entry_audio', 'transcript'], ['entry_photos', 'ai_person_flag'], ['inquiries', 'giving_range'], ['inquiries', 'university_program']];
    let needUpdate = false;
    for (const [t, c] of cols) {
      const ok = (await db.schema.hasTable(t)) && (await db.schema.hasColumn(t, c));
      if (!ok) needUpdate = true;
      console.log(`  ${ok ? 'OK     ' : 'MISSING'}  ${t}.${c}`);
    }
    console.log('\nIf tables are MISSING, open pgAdmin > your database > Query Tool, then run db/schema.sql and db/seed.sql.');
    console.log('Already have data you want to keep? Run  npm run db:migrate  instead to add only the new tables.');
    if (needUpdate) console.log('Columns MISSING? Run  npm run db:migrate  (adds them and keeps your data).');
  } catch (err) {
    console.error('Could not connect:', err.message);
    console.error('Check the DB_* values in your .env file (they should match your pgAdmin server).');
    process.exitCode = 1;
  } finally {
    await db.destroy();
  }
})();

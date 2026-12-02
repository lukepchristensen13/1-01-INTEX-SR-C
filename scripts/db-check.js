// Run with:  npm run db:check
// Tells you whether the app can reach your database and whether the tables exist.
const db = require('../db/knex');

(async () => {
  try {
    const r = await db.raw('select current_database() as db, version() as v');
    console.log('Connected to database:', r.rows[0].db);
    const tables = ['users', 'pillars', 'projects', 'field_entries', 'entry_photos', 'consents', 'inquiries'];
    for (const t of tables) {
      const exists = await db.schema.hasTable(t);
      console.log(`  ${exists ? 'OK     ' : 'MISSING'}  ${t}`);
    }
    // Columns added for the field app's photo resume and "two versions" screen
    const cols = [['field_entries', 'version'], ['field_entries', 'photo_count'], ['field_entries', 'updated_by'], ['entry_photos', 'client_photo_id']];
    let needUpdate = false;
    for (const [t, c] of cols) {
      const ok = (await db.schema.hasTable(t)) && (await db.schema.hasColumn(t, c));
      if (!ok) needUpdate = true;
      console.log(`  ${ok ? 'OK     ' : 'MISSING'}  ${t}.${c}`);
    }
    console.log('\nIf tables are MISSING, open pgAdmin > your database > Query Tool, then run db/schema.sql and db/seed.sql.');
    if (needUpdate) console.log('If only columns are MISSING, run db/migrations/002-field-sync.sql once in the Query Tool (keeps your data).');
  } catch (err) {
    console.error('Could not connect:', err.message);
    console.error('Check the DB_* values in your .env file (they should match your pgAdmin server).');
    process.exitCode = 1;
  } finally {
    await db.destroy();
  }
})();

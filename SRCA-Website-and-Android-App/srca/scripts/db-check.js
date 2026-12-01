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
    console.log('\nIf tables are MISSING, open pgAdmin > your database > Query Tool, then run db/schema.sql and db/seed.sql.');
  } catch (err) {
    console.error('Could not connect:', err.message);
    console.error('Check the DB_* values in your .env file (they should match your pgAdmin server).');
    process.exitCode = 1;
  } finally {
    await db.destroy();
  }
})();

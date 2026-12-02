// Runs every file in db/migrations (in name order) that hasn't run yet.
// Usage:  npm run db:migrate
// Uses the same .env database settings as the app, so it works on your
// laptop and on the AWS database. It never deletes data.
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const db = require('../db/knex');

(async () => {
  const dir = path.join(__dirname, '..', 'db', 'migrations');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();

  // Remember which migrations already ran, so each runs once
  await db.raw(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name VARCHAR(200) PRIMARY KEY, ran_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  const done = new Set((await db('schema_migrations').select('name')).map((r) => r.name));

  for (const file of files) {
    if (done.has(file)) { console.log(`  skip  ${file} (already ran)`); continue; }
    const sql = fs.readFileSync(path.join(dir, file), 'utf8');
    await db.transaction(async (trx) => {
      await trx.raw(sql);
      await trx('schema_migrations').insert({ name: file });
    });
    console.log(`  ran   ${file}`);
  }
  console.log('Database is up to date.');
  await db.destroy();
})().catch(async (err) => {
  console.error('Migration failed, nothing was changed:', err.message);
  await db.destroy();
  process.exit(1);
});

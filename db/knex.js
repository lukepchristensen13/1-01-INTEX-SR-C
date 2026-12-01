// ------------------------------------------------------------
// Database connection: the ONE place the app connects to Postgres.
//
// It looks for settings in this order:
//   1. DATABASE_URL            (a single connection string)
//   2. RDS_* variables         (set automatically by AWS Elastic Beanstalk
//                               when an RDS database is attached)
//   3. DB_* variables in .env  (your local pgAdmin 4 server)
//
// To connect locally: copy .env.example to .env and fill in DB_PASSWORD etc.
// ------------------------------------------------------------
require('dotenv').config();
const knex = require('knex');

function useSsl() {
  // RDS/Aurora need SSL. Local Postgres usually doesn't.
  return String(process.env.DB_SSL || '').toLowerCase() === 'true' || Boolean(process.env.RDS_HOSTNAME);
}

function connectionSettings() {
  const ssl = useSsl() ? { rejectUnauthorized: false } : false;

  if (process.env.DATABASE_URL) {
    return { connectionString: process.env.DATABASE_URL, ssl };
  }

  if (process.env.RDS_HOSTNAME) {
    return {
      host: process.env.RDS_HOSTNAME,
      port: Number(process.env.RDS_PORT || 5432),
      database: process.env.RDS_DB_NAME,
      user: process.env.RDS_USERNAME,
      password: process.env.RDS_PASSWORD,
      ssl,
    };
  }

  return {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 5432),
    database: process.env.DB_NAME || 'srca',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    ssl,
  };
}

const db = knex({
  client: 'pg',
  connection: connectionSettings(),
  pool: { min: 0, max: 10 },
});

module.exports = db;
module.exports.connectionSettings = connectionSettings;

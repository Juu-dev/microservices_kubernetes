const { Pool } = require("pg");

const pool = new Pool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || "users_db",
  user: process.env.DB_USER || "postgres",
  password: process.env.DB_PASSWORD || "postgres"
});

async function initializeDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE
    )
  `);

  await pool.query(`
    INSERT INTO users (id, name, email)
    VALUES
      (1, 'Alice Nguyen', 'alice@example.com'),
      (2, 'Bao Tran', 'bao@example.com'),
      (5, 'Chris Pham', 'chris@example.com')
    ON CONFLICT (id) DO UPDATE SET
      name = EXCLUDED.name,
      email = EXCLUDED.email
  `);
}

module.exports = {
  pool,
  initializeDatabase
};


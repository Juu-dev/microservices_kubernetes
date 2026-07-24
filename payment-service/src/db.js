const { Pool } = require("pg");

const pool = new Pool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || "payments_db",
  user: process.env.DB_USER || "postgres",
  password: process.env.DB_PASSWORD || "postgres"
});

async function initializeDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS payments (
      id SERIAL PRIMARY KEY,
      amount NUMERIC(10, 2) NOT NULL,
      currency TEXT NOT NULL,
      status TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'order-service'
    )
  `);

  await pool.query(`
    INSERT INTO payments (id, amount, currency, status, source)
    VALUES
      (1, 49.00, 'USD', 'seeded', 'bootstrap')
    ON CONFLICT (id) DO UPDATE SET
      amount = EXCLUDED.amount,
      currency = EXCLUDED.currency,
      status = EXCLUDED.status,
      source = EXCLUDED.source
  `);

  await pool.query(`
    SELECT setval(
      pg_get_serial_sequence('payments', 'id'),
      GREATEST((SELECT COALESCE(MAX(id), 1) FROM payments), 1)
    )
  `);
}

module.exports = {
  pool,
  initializeDatabase
};


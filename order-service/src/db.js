const { Pool } = require("pg");

const pool = new Pool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || "orders_db",
  user: process.env.DB_USER || "postgres",
  password: process.env.DB_PASSWORD || "postgres"
});

async function initializeDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS orders (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      payment_id INTEGER NOT NULL,
      status TEXT NOT NULL
    )
  `);

  await pool.query(`
    INSERT INTO orders (id, user_id, product_id, payment_id, status)
    VALUES
      (1, 5, 10, 1, 'seeded')
    ON CONFLICT (id) DO UPDATE SET
      user_id = EXCLUDED.user_id,
      product_id = EXCLUDED.product_id,
      payment_id = EXCLUDED.payment_id,
      status = EXCLUDED.status
  `);

  await pool.query(`
    SELECT setval(
      pg_get_serial_sequence('orders', 'id'),
      GREATEST((SELECT COALESCE(MAX(id), 1) FROM orders), 1)
    )
  `);
}

module.exports = {
  pool,
  initializeDatabase
};


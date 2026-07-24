const { Pool } = require("pg");

const pool = new Pool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || "products_db",
  user: process.env.DB_USER || "postgres",
  password: process.env.DB_PASSWORD || "postgres"
});

async function initializeDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      price NUMERIC(10, 2) NOT NULL
    )
  `);

  await pool.query(`
    INSERT INTO products (id, name, price)
    VALUES
      (1, 'Mechanical Keyboard', 79.90),
      (2, '27-inch Monitor', 219.50),
      (10, 'Ergonomic Mouse', 49.00)
    ON CONFLICT (id) DO UPDATE SET
      name = EXCLUDED.name,
      price = EXCLUDED.price
  `);
}

module.exports = {
  pool,
  initializeDatabase
};


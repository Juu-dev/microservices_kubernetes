const express = require("express");
const os = require("os");
const { pool, initializeDatabase } = require("./db");

const app = express();
const port = Number(process.env.PORT || 3000);
const serviceName = process.env.SERVICE_NAME || "user-service";

app.get("/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({
      service: serviceName,
      status: "ok",
      database: "connected",
      hostname: os.hostname()
    });
  } catch (error) {
    res.status(500).json({
      service: serviceName,
      status: "error",
      message: error.message,
      hostname: os.hostname()
    });
  }
});

app.get("/users", async (_req, res, next) => {
  try {
    const result = await pool.query("SELECT * FROM users ORDER BY id");
    res.json({
      service: serviceName,
      hostname: os.hostname(),
      items: result.rows
    });
  } catch (error) {
    next(error);
  }
});

app.get("/users/:id", async (req, res, next) => {
  try {
    const result = await pool.query("SELECT * FROM users WHERE id = $1", [req.params.id]);
    if (result.rowCount === 0) {
      return res.status(404).json({ message: "User not found" });
    }

    return res.json({
      service: serviceName,
      hostname: os.hostname(),
      item: result.rows[0]
    });
  } catch (error) {
    return next(error);
  }
});

app.use((error, _req, res, _next) => {
  res.status(500).json({
    service: serviceName,
    message: error.message
  });
});

async function start() {
  await initializeDatabase();
  app.listen(port, () => {
    console.log(`${serviceName} listening on port ${port}`);
  });
}

start().catch((error) => {
  console.error(`Failed to start ${serviceName}:`, error);
  process.exit(1);
});


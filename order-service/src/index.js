const axios = require("axios");
const express = require("express");
const os = require("os");
const { pool, initializeDatabase } = require("./db");

const app = express();
const port = Number(process.env.PORT || 3000);
const serviceName = process.env.SERVICE_NAME || "order-service";

const userServiceUrl = process.env.USER_SERVICE_URL || "http://user-service:3000";
const productServiceUrl = process.env.PRODUCT_SERVICE_URL || "http://product-service:3000";
const paymentServiceUrl = process.env.PAYMENT_SERVICE_URL || "http://payment-service:3000";

app.use(express.json());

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

app.get("/orders", async (_req, res, next) => {
  try {
    const result = await pool.query("SELECT * FROM orders ORDER BY id");
    res.json({
      service: serviceName,
      hostname: os.hostname(),
      items: result.rows
    });
  } catch (error) {
    next(error);
  }
});

app.get("/orders/:id", async (req, res, next) => {
  try {
    const result = await pool.query("SELECT * FROM orders WHERE id = $1", [req.params.id]);
    if (result.rowCount === 0) {
      return res.status(404).json({ message: "Order not found" });
    }

    const order = result.rows[0];
    const [userResponse, productResponse, paymentResponse] = await Promise.all([
      axios.get(`${userServiceUrl}/users/${order.user_id}`),
      axios.get(`${productServiceUrl}/products/${order.product_id}`),
      axios.get(`${paymentServiceUrl}/payments/${order.payment_id}`)
    ]);

    return res.json({
      service: serviceName,
      hostname: os.hostname(),
      item: order,
      dependencies: {
        user: userResponse.data.item,
        product: productResponse.data.item,
        payment: paymentResponse.data.item
      }
    });
  } catch (error) {
    return next(error);
  }
});

app.post("/orders", async (req, res, next) => {
  try {
    const userId = Number(req.body.userId);
    const productId = Number(req.body.productId);

    if (!userId || !productId) {
      return res.status(400).json({ message: "userId and productId are required" });
    }

    const userResponse = await axios.get(`${userServiceUrl}/users/${userId}`);
    const productResponse = await axios.get(`${productServiceUrl}/products/${productId}`);
    const product = productResponse.data.item;

    const paymentResponse = await axios.post(`${paymentServiceUrl}/pay`, {
      amount: Number(product.price),
      currency: "USD",
      source: serviceName
    });

    const payment = paymentResponse.data.item;
    const orderResult = await pool.query(
      `
        INSERT INTO orders (user_id, product_id, payment_id, status)
        VALUES ($1, $2, $3, 'created')
        RETURNING *
      `,
      [userResponse.data.item.id, product.id, payment.id]
    );

    return res.status(201).json({
      service: serviceName,
      hostname: os.hostname(),
      item: orderResult.rows[0],
      dependencies: {
        user: userResponse.data.item,
        product,
        payment
      }
    });
  } catch (error) {
    return next(error);
  }
});

app.use((error, _req, res, _next) => {
  const status = error.response?.status || 500;
  res.status(status).json({
    service: serviceName,
    message: error.message,
    upstream: error.response?.data || null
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


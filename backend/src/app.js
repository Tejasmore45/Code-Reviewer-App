const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const redis = require("./config/redis");
const reviewRoutes = require("./routes/reviewRoutes");

const app = express();

app.use(cors());
app.use(express.json());

app.get("/health", async (_req, res) => {
  const out = { ok: true, mongo: "unknown", redis: "unknown" };
  try {
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.db.admin().ping();
      out.mongo = "up";
    } else {
      out.mongo = "down";
      out.ok = false;
    }
  } catch {
    out.mongo = "down";
    out.ok = false;
  }
  try {
    await redis.ping();
    out.redis = "up";
  } catch {
    out.redis = "down";
    out.ok = false;
  }
  res.status(out.ok ? 200 : 503).json(out);
});

app.use("/api/reviews", reviewRoutes);

app.get("/", (req, res) => {
  res.send("API running...");
});

module.exports = app;

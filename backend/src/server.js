require("dotenv").config();
const http = require("http");
const app = require("./app");
const connectDB = require("./config/db");
const attachSocket = require("./socket");
const subscribeReviewEvents = require("./redisSubscriber");
const { log } = require("./lib/log");

const PORT = process.env.PORT || 5000;

async function start() {
  await connectDB();

  log("api", "Subscribing to Redis channel review:events for Socket.IO fan-out");
  const server = http.createServer(app);
  const io = attachSocket(server);
  subscribeReviewEvents(io);

  server.listen(PORT, () => {
    log("api", `HTTP + Socket.IO listening`, {
      port: PORT,
      redis: `${process.env.REDIS_HOST}:${process.env.REDIS_PORT}`,
    });
  });
}

start().catch((err) => {
  console.error("Server failed to start:", err.message);
  process.exit(1);
});

const connection = require("./config/redis");

function subscribeReviewEvents(io) {
  const sub = connection.duplicate();
  sub.subscribe("review:events", (err) => {
    if (err) console.error("Redis subscribe error:", err.message);
  });
  sub.on("message", (_channel, message) => {
    try {
      const data = JSON.parse(message);
      const rid = data.reviewId;
      if (!rid) return;
      io.to(`review:${rid}`).emit("review:update", data);
    } catch (e) {
      console.error("review:events parse error:", e.message);
    }
  });
  return sub;
}

module.exports = subscribeReviewEvents;

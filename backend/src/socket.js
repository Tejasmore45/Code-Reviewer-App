const { Server } = require("socket.io");
const Review = require("./models/Review");

function attachSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: true, credentials: true },
    path: "/socket.io",
  });

  io.on("connection", (socket) => {
    socket.on("subscribe", async ({ reviewId, token }) => {
      try {
        if (!reviewId || !token) {
          socket.emit("error", { message: "reviewId and token required" });
          return;
        }
        const review = await Review.findById(reviewId).select("+subscribeToken");
        if (!review || review.subscribeToken !== token) {
          socket.emit("error", { message: "Unauthorized" });
          return;
        }
        socket.join(`review:${reviewId}`);
        socket.emit("subscribed", { reviewId });
      } catch {
        socket.emit("error", { message: "Invalid request" });
      }
    });
  });

  return io;
}

module.exports = attachSocket;

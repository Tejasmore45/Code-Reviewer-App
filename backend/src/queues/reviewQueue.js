const { Queue } = require("bullmq");
const connection = require("../config/redis");

const reviewQueue = new Queue("reviewQueue", {
  connection,
  defaultJobOptions: {
    attempts: 2,
    backoff: {
      type: "exponential",
      delay: 5000,
    },
    removeOnComplete: 50,
    removeOnFail: 100,
  },
});

module.exports = reviewQueue;

const IORedis = require("ioredis");

let publisher;

function getPublisher() {
  if (!publisher) {
    publisher = new IORedis({
      host: process.env.REDIS_HOST,
      port: process.env.REDIS_PORT,
      maxRetriesPerRequest: null,
      lazyConnect: true,
    });
  }
  return publisher;
}

async function publishReviewEvent(payload) {
  const pub = getPublisher();
  await pub.publish("review:events", JSON.stringify(payload));
}

module.exports = { publishReviewEvent };

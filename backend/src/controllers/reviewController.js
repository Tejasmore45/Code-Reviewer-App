const crypto = require("crypto");
const Review = require("../models/Review");
const reviewQueue = require("../queues/reviewQueue");
const { log } = require("../lib/log");
const { normalizeReviewPayload, serializeReview } = require("../lib/reviews");

exports.createReview = async (req, res) => {
  try {
    const parsed = normalizeReviewPayload(req.body);
    if (!parsed.ok) {
      return res.status(parsed.status).json({
        message: parsed.message,
      });
    }
    const { code, language, repoUrl, sourceType } = parsed.value;

    const subscribeToken = crypto.randomBytes(32).toString("hex");
    const queuedAt = new Date();

    const review = await Review.create({
      code,
      language,
      repoUrl: repoUrl || undefined,
      sourceType,
      status: "pending",
      stage: "queued",
      subscribeToken,
      timings: { queuedAt },
    });

    log("api", "Review document saved (pending)", {
      reviewId: String(review._id),
      language,
      sourceType,
      hasCode: Boolean(code),
      hasRepoUrl: Boolean(repoUrl),
    });

    const bullJob = await reviewQueue.add("reviewJob", {
      reviewId: review._id,
      code,
      language,
      repoUrl,
      sourceType,
      queuedAt: queuedAt.toISOString(),
    });

    log("api", "BullMQ job enqueued on reviewQueue", {
      reviewId: String(review._id),
      bullJobId: bullJob.id,
      bullJobName: bullJob.name,
    });

    res.status(201).json({
      message: "Review submitted successfully",
      reviewId: review._id,
      subscribeToken,
      review: serializeReview(review),
    });
  } catch (error) {
    log("api", "createReview failed", { error: error.message });
    res.status(500).json({ message: error.message });
  }
};

exports.getReviewById = async (req, res) => {
  try {
    const review = await Review.findById(req.params.id);
    if (!review) {
      return res.status(404).json({ message: "Review not found" });
    }

    return res.json(serializeReview(review));
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

exports.listReviews = async (_req, res) => {
  try {
    const reviews = await Review.find().sort({ createdAt: -1 }).limit(50);
    return res.json(reviews.map(serializeReview));
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

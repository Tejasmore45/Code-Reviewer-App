const express = require("express");
const router = express.Router();
const {
  createReview,
  getReviewById,
  listReviews,
} = require("../controllers/reviewController");

router.get("/", listReviews);
router.post("/", createReview);
router.get("/:id", getReviewById);

module.exports = router;

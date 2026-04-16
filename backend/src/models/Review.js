const mongoose = require("mongoose");
const { createReviewSchemaDefinition } = require("../../../shared/reviewSchema");

const reviewSchema = createReviewSchemaDefinition(mongoose);

module.exports = mongoose.model("Review", reviewSchema);

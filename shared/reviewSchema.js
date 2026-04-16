const REVIEW_STATUSES = ["pending", "processing", "completed", "failed"];
const REVIEW_STAGES = ["queued", "ingesting", "reviewing", "completed", "failed"];
const REVIEW_SOURCE_TYPES = ["snippet", "github_repo", "mixed"];

function createReviewSchemaDefinition(mongoose) {
  return new mongoose.Schema(
    {
      code: { type: String, default: "" },
      language: { type: String, default: "javascript" },
      repoUrl: { type: String },
      sourceType: {
        type: String,
        enum: REVIEW_SOURCE_TYPES,
        required: true,
      },
      status: {
        type: String,
        enum: REVIEW_STATUSES,
        default: "pending",
      },
      stage: {
        type: String,
        enum: REVIEW_STAGES,
        default: "queued",
      },
      result: { type: String },
      reportMarkdown: { type: String },
      error: { type: String },
      subscribeToken: { type: String, required: true, select: false },
      repoMeta: {
        owner: String,
        repo: String,
        branch: String,
        commitSha: String,
      },
      ingestion: {
        selectedFileCount: { type: Number, default: 0 },
        skippedFileCount: { type: Number, default: 0 },
        totalChars: { type: Number, default: 0 },
        truncated: { type: Boolean, default: false },
        summary: { type: String },
      },
      findings: [
        {
          severity: {
            type: String,
            enum: ["critical", "high", "medium", "low"],
            required: true,
          },
          category: {
            type: String,
            enum: [
              "bugs",
              "security",
              "performance",
              "maintainability",
              "best_practices",
            ],
            required: true,
          },
          filePath: { type: String },
          line: { type: Number },
          title: { type: String, required: true },
          summary: { type: String, required: true },
          recommendation: { type: String, required: true },
        },
      ],
      timings: {
        queuedAt: Date,
        processingStartedAt: Date,
        completedAt: Date,
      },
      metrics: {
        queueWaitMs: Number,
        processingMs: Number,
        parseDegraded: { type: Boolean, default: false },
      },
    },
    { timestamps: true }
  );
}

module.exports = {
  REVIEW_SOURCE_TYPES,
  REVIEW_STAGES,
  REVIEW_STATUSES,
  createReviewSchemaDefinition,
};

const test = require("node:test");
const assert = require("node:assert");
const {
  normalizeReviewPayload,
  serializeReview,
} = require("../src/lib/reviews");

test("normalizeReviewPayload rejects empty body", () => {
  const result = normalizeReviewPayload({});
  assert.strictEqual(result.ok, false);
  assert.strictEqual(result.status, 400);
});

test("normalizeReviewPayload rejects non-GitHub repo URLs", () => {
  const result = normalizeReviewPayload({ repoUrl: "https://gitlab.com/org/repo" });
  assert.strictEqual(result.ok, false);
  assert.match(result.message, /GitHub repository URLs/);
});

test("normalizeReviewPayload detects mixed input correctly", () => {
  const result = normalizeReviewPayload({
    code: "console.log('hi')",
    language: "TypeScript",
    repoUrl: "https://github.com/octocat/Hello-World",
  });
  assert.strictEqual(result.ok, true);
  assert.deepStrictEqual(result.value, {
    code: "console.log('hi')",
    language: "typescript",
    repoUrl: "https://github.com/octocat/Hello-World",
    sourceType: "mixed",
  });
});

test("serializeReview returns the normalized API contract", () => {
  const output = serializeReview({
    _id: 123,
    code: "",
    language: "javascript",
    repoUrl: "https://github.com/octocat/Hello-World",
    sourceType: "github_repo",
    status: "processing",
    stage: "ingesting",
    reportMarkdown: "# Review",
    findings: [{ title: "Issue" }],
    ingestion: { selectedFileCount: 3 },
  });

  assert.deepStrictEqual(output, {
    _id: "123",
    code: "",
    language: "javascript",
    repoUrl: "https://github.com/octocat/Hello-World",
    sourceType: "github_repo",
    status: "processing",
    stage: "ingesting",
    result: "# Review",
    reportMarkdown: "# Review",
    error: null,
    repoMeta: {},
    ingestion: { selectedFileCount: 3 },
    findings: [{ title: "Issue" }],
    timings: {},
    metrics: {},
    createdAt: undefined,
    updatedAt: undefined,
  });
});

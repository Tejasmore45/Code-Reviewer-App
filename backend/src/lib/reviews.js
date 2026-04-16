function detectSourceType({ code, repoUrl }) {
  if (code && repoUrl) return "mixed";
  if (repoUrl) return "github_repo";
  return "snippet";
}

function isValidGithubRepoUrl(url) {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol.startsWith("http") &&
      parsed.hostname.toLowerCase() === "github.com" &&
      parsed.pathname.split("/").filter(Boolean).length >= 2
    );
  } catch {
    return false;
  }
}

function normalizeReviewPayload(body = {}) {
  const code = typeof body.code === "string" ? body.code.trim() : "";
  const language =
    typeof body.language === "string" && body.language.trim()
      ? body.language.trim().toLowerCase()
      : "javascript";
  const repoUrl =
    typeof body.repoUrl === "string" ? body.repoUrl.trim() : "";

  if (!code && !repoUrl) {
    return {
      ok: false,
      status: 400,
      message: "Either `code` or `repoUrl` must be provided.",
    };
  }

  if (repoUrl && !isValidGithubRepoUrl(repoUrl)) {
    return {
      ok: false,
      status: 400,
      message: "Only valid GitHub repository URLs are supported.",
    };
  }

  return {
    ok: true,
    value: {
      code,
      language,
      repoUrl,
      sourceType: detectSourceType({ code, repoUrl }),
    },
  };
}

function serializeReview(review) {
  if (!review) return review;
  const raw = typeof review.toObject === "function" ? review.toObject() : review;
  return {
    _id: String(raw._id),
    code: raw.code || "",
    language: raw.language || "javascript",
    repoUrl: raw.repoUrl,
    sourceType: raw.sourceType || "snippet",
    status: raw.status || "pending",
    stage: raw.stage || "queued",
    result: raw.result || raw.reportMarkdown || null,
    reportMarkdown: raw.reportMarkdown || raw.result || null,
    error: raw.error || null,
    repoMeta: raw.repoMeta || {},
    ingestion: raw.ingestion || {},
    findings: Array.isArray(raw.findings) ? raw.findings : [],
    timings: raw.timings || {},
    metrics: raw.metrics || {},
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

module.exports = {
  normalizeReviewPayload,
  serializeReview,
};

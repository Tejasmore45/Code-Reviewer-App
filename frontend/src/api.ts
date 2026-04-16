import type { CreateReviewResponse, Review } from "./types";

const base = "/api";

export async function createReview(body: {
  code?: string;
  language?: string;
  repoUrl?: string;
}): Promise<CreateReviewResponse> {
  const res = await fetch(`${base}/reviews`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { message?: string }).message || res.statusText);
  }
  return {
    ...(data as CreateReviewResponse),
    review: normalizeReview(
      (((data as CreateReviewResponse).review ?? {}) as unknown) as Record<string, unknown>
    ),
  };
}

export async function getReview(id: string): Promise<Review> {
  const res = await fetch(`${base}/reviews/${id}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { message?: string }).message || res.statusText);
  }
  return normalizeReview(data);
}

export async function listReviews(): Promise<Review[]> {
  const res = await fetch(`${base}/reviews`);
  const data = await res.json().catch(() => []);
  if (!res.ok) {
    throw new Error(res.statusText);
  }
  return Array.isArray(data) ? data.map(normalizeReview) : [];
}

export function normalizeReview(raw: Record<string, unknown> | null | undefined): Review {
  const value = raw ?? {};
  const id =
    typeof value._id === "string"
      ? value._id
      : value._id && typeof value._id === "object" && "$oid" in (value._id as object)
        ? String((value._id as { $oid: string }).$oid)
        : String(value._id ?? "");
  return {
    _id: id,
    code: String(value.code ?? ""),
    language: String(value.language ?? "javascript"),
    repoUrl: value.repoUrl ? String(value.repoUrl) : undefined,
    sourceType:
      value.sourceType === "github_repo" || value.sourceType === "mixed"
        ? value.sourceType
        : "snippet",
    status: value.status as Review["status"],
    stage:
      value.stage === "ingesting" ||
      value.stage === "reviewing" ||
      value.stage === "completed" ||
      value.stage === "failed"
        ? value.stage
        : "queued",
    result: value.result != null ? String(value.result) : undefined,
    reportMarkdown:
      value.reportMarkdown != null ? String(value.reportMarkdown) : undefined,
    error: value.error != null ? String(value.error) : undefined,
    repoMeta:
      value.repoMeta && typeof value.repoMeta === "object"
        ? (value.repoMeta as Review["repoMeta"])
        : undefined,
    ingestion:
      value.ingestion && typeof value.ingestion === "object"
        ? (value.ingestion as Review["ingestion"])
        : undefined,
    findings: Array.isArray(value.findings)
      ? (value.findings as Review["findings"])
      : [],
    timings:
      value.timings && typeof value.timings === "object"
        ? (value.timings as Review["timings"])
        : undefined,
    metrics:
      value.metrics && typeof value.metrics === "object"
        ? (value.metrics as Review["metrics"])
        : undefined,
    createdAt: value.createdAt ? String(value.createdAt) : undefined,
    updatedAt: value.updatedAt ? String(value.updatedAt) : undefined,
  };
}

export function isTerminalStatus(s: Review["status"]): boolean {
  return s === "completed" || s === "failed";
}

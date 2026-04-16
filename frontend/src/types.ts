export type ReviewStatus = "pending" | "processing" | "completed" | "failed";
export type ReviewStage = "queued" | "ingesting" | "reviewing" | "completed" | "failed";
export type ReviewSourceType = "snippet" | "github_repo" | "mixed";

export interface Finding {
  severity: "critical" | "high" | "medium" | "low";
  category:
    | "bugs"
    | "security"
    | "performance"
    | "maintainability"
    | "best_practices";
  filePath?: string;
  line?: number;
  title: string;
  summary: string;
  recommendation: string;
}

export interface RepoMeta {
  owner?: string;
  repo?: string;
  branch?: string;
  commitSha?: string;
}

export interface IngestionSummary {
  selectedFileCount?: number;
  skippedFileCount?: number;
  totalChars?: number;
  truncated?: boolean;
  summary?: string;
}

export interface ReviewTimings {
  queuedAt?: string;
  processingStartedAt?: string;
  completedAt?: string;
}

export interface ReviewMetrics {
  queueWaitMs?: number;
  processingMs?: number;
  parseDegraded?: boolean;
}

export interface Review {
  _id: string;
  code: string;
  language: string;
  repoUrl?: string;
  sourceType: ReviewSourceType;
  status: ReviewStatus;
  stage: ReviewStage;
  result?: string | null;
  reportMarkdown?: string | null;
  error?: string | null;
  repoMeta?: RepoMeta;
  ingestion?: IngestionSummary;
  findings?: Finding[];
  timings?: ReviewTimings;
  metrics?: ReviewMetrics;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateReviewResponse {
  message: string;
  reviewId: string;
  subscribeToken: string;
  review: Review;
}

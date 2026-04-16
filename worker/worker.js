require("dotenv").config();
const { Worker } = require("bullmq");
const IORedis = require("ioredis");
const mongoose = require("mongoose");

const Review = require("./models/Review");
const { generateReview } = require("./lib/llm");
const { publishReviewEvent } = require("./lib/publishReviewEvent");
const { buildRepoSnapshot } = require("./services/githubRepo");
const { parseReviewResponse } = require("./lib/reviewFormatter");
const { log } = require("./lib/log");

const connection = new IORedis({
  host: process.env.REDIS_HOST,
  port: process.env.REDIS_PORT,
  maxRetriesPerRequest: null,
});
let hasLoggedReady = false;

async function emit(reviewId, payload) {
  const id = String(reviewId);
  try {
    await publishReviewEvent({ reviewId: id, ...payload });
    log("worker", "Published review:events to Redis", {
      reviewId: id,
      status: payload.status,
    });
  } catch (e) {
    console.warn("publishReviewEvent failed:", e.message);
  }
}

async function updateStage(reviewId, stage, extra = {}) {
  const status =
    stage === "completed"
      ? "completed"
      : stage === "failed"
        ? "failed"
        : "processing";
  await Review.findByIdAndUpdate(reviewId, {
    stage,
    status,
    ...extra,
  });
  await emit(reviewId, {
    status,
    stage,
    ...extra,
  });
}

function startWorker() {
  const worker = new Worker(
    "reviewQueue",
    async (job) => {
      const {
        reviewId,
        code,
        language = "javascript",
        repoUrl = "",
        sourceType = "snippet",
        queuedAt,
      } = job.data;
      const t0 = Date.now();

      log("worker", "Job handler started", {
        bullJobId: job.id,
        reviewId: String(reviewId),
        attemptsMade: job.attemptsMade,
      });

      try {
        const processingStartedAt = new Date();
        log("worker", "Updating DB → processing", { reviewId: String(reviewId) });
        await updateStage(reviewId, "reviewing", {
          error: null,
          timings: {
            queuedAt: queuedAt ? new Date(queuedAt) : undefined,
            processingStartedAt,
          },
          metrics: {
            queueWaitMs: queuedAt
              ? Math.max(0, processingStartedAt.getTime() - new Date(queuedAt).getTime())
              : undefined,
          },
        });

        let snapshotText = "";
        let repoMeta = undefined;
        let ingestion = undefined;
        if (repoUrl) {
          log("worker", "Fetching GitHub repository snapshot", { repoUrl });
          await updateStage(reviewId, "ingesting");
          const tIngest = Date.now();
          const repoSnapshot = await buildRepoSnapshot(repoUrl);
          snapshotText = repoSnapshot.snapshotText;
          repoMeta = repoSnapshot.repoMeta;
          ingestion = repoSnapshot.ingestion;
          await Review.findByIdAndUpdate(reviewId, {
            repoMeta,
            ingestion,
          });
          await emit(reviewId, {
            status: "processing",
            stage: "ingesting",
            repoMeta,
            ingestion,
          });
          log("worker", "Repository snapshot ready", {
            reviewId: String(reviewId),
            ms: Date.now() - tIngest,
            selectedFileCount: ingestion.selectedFileCount,
            totalChars: ingestion.totalChars,
          });
        }

        await updateStage(reviewId, "reviewing", {
          repoMeta,
          ingestion,
        });

        const prompt = [
          "You are a senior software engineer reviewing a code submission.",
          "Prefer correctness over generic advice. Do not invent requirements.",
          "If the code is correct, say so and focus on real edge cases or maintainability issues only.",
          "Return JSON if possible using this schema:",
          '{"summary":"short paragraph","findings":[{"severity":"critical|high|medium|low","category":"bugs|security|performance|maintainability|best_practices","filePath":"optional","line":0,"title":"short title","summary":"why it matters","recommendation":"what to change"}],"notes":["optional extra notes"]}',
          "If you cannot produce strict JSON, return a short markdown review with sections for Summary and Findings.",
          "Limit to the strongest 3 findings.",
          "",
          `Source type: ${sourceType}`,
          `Language: ${language}`,
          repoUrl ? `Repository URL: ${repoUrl}` : "",
          repoMeta?.branch ? `Default branch: ${repoMeta.branch}` : "",
          ingestion?.summary ? `Repository snapshot: ${ingestion.summary}` : "",
          "",
          code ? `Inline submission:\n${code}` : "No inline snippet provided.",
          snapshotText ? `\nRepository snapshot:\n${snapshotText}` : "",
        ]
          .filter(Boolean)
          .join("\n");

        log("worker", "Calling LLM (this can take minutes on CPU)", {
          reviewId: String(reviewId),
          promptChars: prompt.length,
          provider: process.env.LLM_PROVIDER || "ollama",
        });
        const tLlm = Date.now();
        const result = await generateReview(prompt);
        log("worker", "LLM returned", {
          reviewId: String(reviewId),
          ms: Date.now() - tLlm,
          resultChars: typeof result === "string" ? result.length : 0,
        });
        const completedAt = new Date();
        const parsed = parseReviewResponse(result, {
          sourceType,
          language,
          repoUrl,
          repoMeta,
          ingestion,
        });

        await Review.findByIdAndUpdate(reviewId, {
          status: "completed",
          stage: "completed",
          result: parsed.reportMarkdown,
          reportMarkdown: parsed.reportMarkdown,
          findings: parsed.findings,
          repoMeta,
          ingestion,
          error: null,
          timings: {
            queuedAt: queuedAt ? new Date(queuedAt) : undefined,
            processingStartedAt,
            completedAt,
          },
          metrics: {
            queueWaitMs: queuedAt
              ? Math.max(0, processingStartedAt.getTime() - new Date(queuedAt).getTime())
              : undefined,
            processingMs: completedAt.getTime() - processingStartedAt.getTime(),
            parseDegraded: parsed.parseDegraded,
          },
        });
        await emit(reviewId, {
          status: "completed",
          stage: "completed",
          result: parsed.reportMarkdown,
          reportMarkdown: parsed.reportMarkdown,
          findings: parsed.findings,
          repoMeta,
          ingestion,
          metrics: {
            processingMs: completedAt.getTime() - processingStartedAt.getTime(),
            parseDegraded: parsed.parseDegraded,
          },
          error: null,
        });

        log("worker", "Review completed", {
          reviewId: String(reviewId),
          totalMs: Date.now() - t0,
        });
      } catch (error) {
        log("worker", "Job handler error", {
          reviewId: String(reviewId),
          message: error.message,
          totalMs: Date.now() - t0,
        });
        console.error(error);

        const completedAt = new Date();
        await Review.findByIdAndUpdate(reviewId, {
          status: "failed",
          stage: "failed",
          result: null,
          reportMarkdown: null,
          findings: [],
          error: error.message || "AI processing failed",
          timings: {
            queuedAt: queuedAt ? new Date(queuedAt) : undefined,
            completedAt,
          },
        });
        await emit(reviewId, {
          status: "failed",
          stage: "failed",
          result: null,
          error: error.message || "AI processing failed",
        });
      }
    },
    { connection }
  );

  worker.on("ready", () => {
    if (!hasLoggedReady) {
      log("worker", 'BullMQ worker ready — consuming queue "reviewQueue"');
      hasLoggedReady = true;
      return;
    }
    log("worker", "BullMQ worker connection re-ready");
  });

  worker.on("active", (job) => {
    log("worker", "Job became active (picked from Redis)", {
      bullJobId: job.id,
      reviewId: job.data?.reviewId ? String(job.data.reviewId) : undefined,
    });
  });

  worker.on("completed", (job) => {
    log("worker", "BullMQ reported job completed", { bullJobId: job.id });
  });

  worker.on("failed", (job, err) => {
    log("worker", "BullMQ reported job failed", {
      bullJobId: job?.id,
      err: err?.message,
    });
  });

  worker.on("error", (err) => {
    log("worker", "Worker runtime error", { message: err.message });
    console.error(err);
  });

  connection.on("reconnecting", () => {
    log("worker", "Redis reconnecting");
  });

  connection.on("ready", () => {
    if (hasLoggedReady) {
      log("worker", "Redis connection ready");
    }
  });

  worker.on("stalled", (jobId) => {
    log("worker", "Job stalled (check Redis / long GC)", { bullJobId: jobId });
  });

  return worker;
}

async function bootstrap() {
  try {
    log("worker", "Starting worker", {
      redis: `${process.env.REDIS_HOST}:${process.env.REDIS_PORT}`,
      llmProvider: process.env.LLM_PROVIDER || "ollama",
    });
    await mongoose.connect(process.env.MONGO_URI);
    log("worker", "MongoDB connected");
    startWorker();
  } catch (error) {
    console.error("Worker startup failed:", error.message);
    process.exit(1);
  }
}

bootstrap();

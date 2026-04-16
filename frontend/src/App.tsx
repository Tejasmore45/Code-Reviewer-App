import { useCallback, useEffect, useState, type FormEvent } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { createReview, getReview, isTerminalStatus, listReviews } from "./api";
import type { Finding, Review } from "./types";
import { useReviewSocket } from "./useReviewSocket";
import "./App.css";

const LANGUAGES = [
  "javascript", "typescript", "python", "go", "rust",
  "java", "csharp", "cpp", "ruby", "other",
];

const STAGE_LABELS: Record<Review["stage"], string> = {
  queued: "Queued",
  ingesting: "Ingesting Repo",
  reviewing: "Reviewing",
  completed: "Completed",
  failed: "Failed",
};

function StatusBadge({ status }: { status: Review["status"] }) {
  const map: Record<Review["status"], string> = {
    pending: "status-pending",
    processing: "status-processing",
    completed: "status-completed",
    failed: "status-failed",
  };
  return <span className={`status-badge ${map[status]}`}>{status}</span>;
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };
  return (
    <button className="btn-copy" onClick={copy} title="Copy to clipboard">
      {copied ? "✓ Copied" : "Copy"}
    </button>
  );
}

function timeAgo(dateStr?: string) {
  if (!dateStr) return "";
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function App() {
  const [mode, setMode] = useState<"snippet" | "github_repo" | "mixed">("snippet");
  const [code, setCode] = useState("function add(a, b) {\n  return a + b;\n}");
  const [language, setLanguage] = useState("javascript");
  const [repoUrl, setRepoUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [activeReviewId, setActiveReviewId] = useState<string | null>(null);
  const [subscribeToken, setSubscribeToken] = useState<string | null>(null);

  const [history, setHistory] = useState<Review[]>([]);
  const [historyReview, setHistoryReview] = useState<Review | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const { review: liveReview, socketConnected } = useReviewSocket(activeReviewId, subscribeToken);
  const review = activeReviewId ? liveReview : historyReview;

  const fetchHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      setHistory(await listReviews());
    } catch { /* ignore */ }
    finally { setLoadingHistory(false); }
  }, []);

  useEffect(() => { void fetchHistory(); }, [fetchHistory]);

  useEffect(() => {
    if (liveReview && isTerminalStatus(liveReview.status)) void fetchHistory();
  }, [liveReview?.status, fetchHistory]);

  const reset = () => {
    setActiveReviewId(null);
    setSubscribeToken(null);
    setHistoryReview(null);
  };

  const onSubmit = useCallback(async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    setHistoryReview(null);
    const trimmedCode = (mode === "snippet" || mode === "mixed") ? code.trim() : "";
    const trimmedRepo = (mode === "github_repo" || mode === "mixed") ? repoUrl.trim() : "";
    if (!trimmedCode && !trimmedRepo) {
      setFormError("Provide code and/or a GitHub repository URL.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await createReview({ code: trimmedCode, language, repoUrl: trimmedRepo || undefined });
      setActiveReviewId(res.reviewId);
      setSubscribeToken(res.subscribeToken);
      setHistoryReview(res.review);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Submit failed");
    } finally {
      setSubmitting(false);
    }
  }, [code, language, repoUrl]);

  const openHistoryItem = async (r: Review) => {
    reset();
    try {
      setHistoryReview(await getReview(r._id));
    } catch {
      setHistoryReview(r);
    }
  };

  const displayStatus = review?.status ?? (activeReviewId ? "pending" : null);
  const displayStage = review?.stage ?? (activeReviewId ? "queued" : null);
  const resultMarkdown = review?.reportMarkdown ?? review?.result;

  return (
    <div className="app">
      <header className="header">
        <h1>AI Code Reviewer</h1>
        <p className="tagline">
          Review code snippets or bounded GitHub repository snapshots. Reviews run in
          the background and stream stage updates in real time.
        </p>
      </header>

      <div className="layout">
        {/* History sidebar */}
        <aside className="sidebar">
          <div className="sidebar-head">
            <h2>History</h2>
            <button className="btn-refresh" onClick={fetchHistory} disabled={loadingHistory} title="Refresh">
              {loadingHistory ? "…" : "↻"}
            </button>
          </div>

          {history.length === 0 && !loadingHistory && (
            <p className="sidebar-empty">No reviews yet.</p>
          )}

          <ul className="history-list">
            {history.map((r) => (
              <li
                key={r._id}
                className={`history-item${review?._id === r._id ? " history-item--active" : ""}`}
                onClick={() => openHistoryItem(r)}
              >
                <div className="history-item-top">
                  <span className="history-lang">{r.language}</span>
                  <StatusBadge status={r.status} />
                </div>
                <p className="history-snippet">
                  {r.code.slice(0, 60).replace(/\n/g, " ")}{r.code.length > 60 ? "…" : ""}
                </p>
                <span className="history-time">{timeAgo(r.createdAt)}</span>
              </li>
            ))}
          </ul>
        </aside>

        <main className="main">
          {/* New review form */}
          <section className="panel">
            <h2>New review</h2>
            <form onSubmit={onSubmit} className="form">
              <div className="mode-switch" role="tablist" aria-label="Review mode">
                <button type="button" className={mode === "snippet" ? "mode-pill mode-pill--active" : "mode-pill"} onClick={() => setMode("snippet")}>
                  Snippet
                </button>
                <button type="button" className={mode === "github_repo" ? "mode-pill mode-pill--active" : "mode-pill"} onClick={() => setMode("github_repo")}>
                  GitHub Repo
                </button>
                <button type="button" className={mode === "mixed" ? "mode-pill mode-pill--active" : "mode-pill"} onClick={() => setMode("mixed")}>
                  Mixed
                </button>
              </div>

              <label className="field">
                <span>Language</span>
                <select value={language} onChange={(e) => setLanguage(e.target.value)}>
                  {LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
                </select>
              </label>

              {(mode === "snippet" || mode === "mixed") && (
                <label className="field">
                  <span>Code</span>
                  <textarea
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    rows={14}
                    placeholder="function foo() { ... }"
                    spellCheck={false}
                  />
                </label>
              )}

              {(mode === "github_repo" || mode === "mixed") && (
                <label className="field">
                  <span>GitHub repo URL</span>
                  <input
                    type="url"
                    value={repoUrl}
                    onChange={(e) => setRepoUrl(e.target.value)}
                    placeholder="https://github.com/owner/repo"
                  />
                </label>
              )}

              <p className="helper-text">
                Repo reviews use a bounded GitHub API snapshot of selected text/code
                files, not an unlimited full clone.
              </p>

              {formError && <p className="error-text">{formError}</p>}

              <div className="actions">
                <button type="submit" disabled={submitting} className="btn-primary">
                  {submitting ? "Submitting…" : "Run review"}
                </button>
                {(activeReviewId || historyReview) && (
                  <button type="button" onClick={reset} className="btn-ghost">Clear</button>
                )}
              </div>
            </form>
          </section>

          {/* Result panel */}
          <section className="panel panel-result">
              <div className="panel-head">
                <h2>Result</h2>
                <div className="meta">
                  {displayStatus && <StatusBadge status={displayStatus} />}
                  {displayStage && <span className="stage-pill">{STAGE_LABELS[displayStage as Review["stage"]]}</span>}
                  {activeReviewId && (
                    <span className={socketConnected ? "conn-live" : "conn-poll"} title="WebSocket vs polling">
                      {socketConnected ? "Live" : "Polling"}
                    </span>
                  )}
                  {resultMarkdown && <CopyButton text={resultMarkdown} />}
                </div>
              </div>

            {!review && !activeReviewId && (
              <p className="placeholder">Submit a review or select one from history.</p>
            )}
            {activeReviewId && !review && (
              <p className="placeholder">Loading review…</p>
            )}

            {review && (
              <div className="result-body">
                <p className="review-id"><code>{review._id}</code></p>

                <div className="timeline">
                  {(["queued", "ingesting", "reviewing", review.stage === "failed" ? "failed" : "completed"] as Review["stage"][]).map((stage) => {
                    const active = review.stage === stage;
                    const done =
                      ["queued", "ingesting", "reviewing", stage].indexOf(review.stage) >=
                      ["queued", "ingesting", "reviewing", stage].indexOf(stage);
                    return (
                      <span key={stage} className={`timeline-step${done ? " timeline-step--done" : ""}${active ? " timeline-step--active" : ""}`}>
                        {STAGE_LABELS[stage]}
                      </span>
                    );
                  })}
                </div>

                <div className="context-grid">
                  <div>
                    <strong>Source</strong>
                    <p>{review.sourceType.replace("_", " ")}</p>
                  </div>
                  <div>
                    <strong>Language</strong>
                    <p>{review.language}</p>
                  </div>
                  {review.repoUrl && (
                    <div>
                      <strong>Repository</strong>
                      <p>{review.repoUrl}</p>
                    </div>
                  )}
                  {review.ingestion?.summary && (
                    <div>
                      <strong>Snapshot</strong>
                      <p>{review.ingestion.summary}</p>
                    </div>
                  )}
                </div>

                {review.status === "failed" && review.error && (
                  <pre className="result-error">{review.error}</pre>
                )}
                {(review.status === "pending" || review.status === "processing") && (
                  <p className="waiting">
                    {review.stage === "ingesting"
                      ? "Collecting repository context…"
                      : review.status === "pending"
                        ? "Queued…"
                        : "Review in progress…"}
                  </p>
                )}
                {review.findings && review.findings.length > 0 && (
                  <div className="finding-list">
                    {review.findings.map((finding: Finding, index: number) => (
                      <div key={`${finding.title}-${index}`} className="finding-item">
                        <div className="finding-item-head">
                          <span className={`finding-severity finding-severity--${finding.severity}`}>{finding.severity}</span>
                          <strong>{finding.title}</strong>
                        </div>
                        <p>{finding.summary}</p>
                      </div>
                    ))}
                  </div>
                )}
                {resultMarkdown && (
                  <div className="result-markdown">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{resultMarkdown}</ReactMarkdown>
                  </div>
                )}
              </div>
            )}
          </section>
        </main>
      </div>

      <footer className="footer">
        Stack: React · Express · MongoDB · Redis (BullMQ) · Socket.IO · GitHub API · Worker + LLM
      </footer>
    </div>
  );
}

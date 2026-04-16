# AI Code Reviewer

Async AI code review platform built with **React**, **Express**, **MongoDB**, **Redis/BullMQ**, a dedicated **worker**, **Socket.IO**, and pluggable **LLM providers**.

The app reviews:
- pasted code snippets
- GitHub repository snapshots fetched through the GitHub API
- mixed submissions with both inline code and repo context

Repository review is intentionally bounded for reliability: the worker selects a capped set of reviewable text/code files plus README context instead of pretending to analyze an unlimited full clone.

## Architecture

```mermaid
flowchart LR
  Browser[React UI]
  API[Express API]
  Redis[(Redis)]
  Worker[BullMQ Worker]
  Mongo[(MongoDB)]
  GitHub[GitHub API]
  LLM[Ollama or OpenAI]

  Browser -->|REST| API
  Browser -->|Socket.IO| API
  API --> Mongo
  API -->|enqueue| Redis
  Redis --> Worker
  Worker --> GitHub
  Worker --> LLM
  Worker --> Mongo
  Worker -->|publish review:events| Redis
  API -->|subscribe review:events| Redis
```

## What It Demonstrates

- Async job orchestration with **Redis** and **BullMQ**
- Real-time stage updates with **Redis pub/sub** and **Socket.IO**
- Worker isolation for LLM and GitHub ingestion work
- Structured review results plus a readable markdown report
- Bounded GitHub repository analysis for demo-safe, resume-safe claims

## Current Review Flow

1. The frontend submits `code`, `repoUrl`, or both.
2. The API validates the request, stores a `Review` document, and enqueues a BullMQ job.
3. The worker moves the review through stages: `queued -> ingesting -> reviewing -> completed/failed`.
4. For GitHub input, the worker fetches repository metadata, README context, and a capped set of text/code files through the GitHub API.
5. The worker asks the configured LLM for structured findings, renders a markdown report, stores both in MongoDB, and publishes updates.
6. The API fans Redis events out to subscribed clients over Socket.IO; the UI also polls as fallback.

## Repository Review Limits

GitHub review is a bounded snapshot, not unrestricted repository indexing.

- GitHub API only; no local clone
- Reviewable text/code files only
- Skips binaries, lockfiles, build output, vendored content, and oversized files
- Caps selected file count and total prompt size to keep the demo reliable

These limits are exposed in the review metadata so the behavior stays honest and explainable.

## Project Layout

| Path | Role |
|------|------|
| [backend/](backend/) | REST API, review validation, BullMQ producer, Redis subscriber, Socket.IO |
| [worker/](worker/) | BullMQ consumer, GitHub snapshot ingestion, LLM review pipeline |
| [frontend/](frontend/) | React + Vite UI for submission, live progress, and review history |
| [shared/](shared/) | Shared review schema contract used by backend and worker |

## Local Setup

### Prerequisites

- Node.js 20+
- MongoDB
- Redis
- Ollama with a pulled model, or an OpenAI API key

### Install

```bash
cd backend && npm install
cd ../worker && npm install
cd ../frontend && npm install
```

### Configure

- Copy [backend/.env.example](backend/.env.example) to `backend/.env`
- Copy [worker/.env.example](worker/.env.example) to `worker/.env`

### Run

```bash
cd backend && npm run dev
cd worker && npm run dev
cd frontend && npm run dev
```

Frontend runs on `http://localhost:5173` and proxies API/WebSocket traffic to the backend on `http://localhost:5000`.

## API

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | MongoDB and Redis readiness |
| GET | `/` | Basic health string |
| POST | `/api/reviews` | Submit `{ code?, language?, repoUrl? }` and receive `reviewId`, `subscribeToken`, and normalized review payload |
| GET | `/api/reviews` | Latest 50 normalized reviews |
| GET | `/api/reviews/:id` | Single normalized review |

Review responses include status/stage metadata, source type, ingestion summary, findings, timings, and the rendered markdown report.

## WebSocket Events

- Client emits `subscribe` with `{ reviewId, token }`
- Server emits `review:update` with stage-aware payloads

The frontend keeps polling as a fallback if live updates disconnect.

## LLM Configuration

| Env | Meaning |
|-----|---------|
| `LLM_PROVIDER` | `ollama` or `openai` |
| `OLLAMA_BASE_URL` | Ollama host URL |
| `OLLAMA_MODEL` | Ollama model name |
| `LLM_TIMEOUT_MS` | LLM request timeout override |
| `OPENAI_API_KEY` | Required for `openai` |
| `OPENAI_MODEL` | OpenAI chat model |
| `GITHUB_TOKEN` | Optional GitHub token for higher rate limits |

## Docker

```bash
docker compose up --build
```

The Compose stack runs MongoDB, Redis, backend, and worker. The frontend is intended to run locally in dev mode or be built separately.

## Tests

```bash
cd backend && npm test
```

Current backend tests cover the review validation and serialization contract used by the API.

## Resume Positioning

Good resume framing for this project:

- Built an asynchronous AI code-review platform using **Express**, **MongoDB**, **Redis/BullMQ**, and a dedicated worker pipeline
- Delivered real-time review stage updates using **Redis pub/sub** and **Socket.IO**
- Implemented bounded **GitHub repository snapshot analysis** with **Ollama/OpenAI**-backed structured findings and markdown reports

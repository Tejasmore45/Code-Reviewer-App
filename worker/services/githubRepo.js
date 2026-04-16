const axios = require("axios");
const { fetchReadmeSnippet, parseGithubUrl } = require("./githubReadme");

function getPositiveInt(name, fallback) {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(String(raw).trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

const MAX_FILES = getPositiveInt("REPO_MAX_FILES", 6);
const MAX_FILE_CHARS = getPositiveInt("REPO_MAX_FILE_CHARS", 3000);
const MAX_TOTAL_CHARS = getPositiveInt("REPO_MAX_TOTAL_CHARS", 12000);
const MAX_TREE_ITEMS = getPositiveInt("REPO_MAX_TREE_ITEMS", 250);

const SKIP_DIR_PATTERNS = [
  /^node_modules\//,
  /^dist\//,
  /^build\//,
  /^coverage\//,
  /^vendor\//,
  /^\.git\//,
];

const SKIP_FILE_PATTERNS = [
  /\.min\./i,
  /\.lock$/i,
  /package-lock\.json$/i,
  /pnpm-lock\.yaml$/i,
  /yarn\.lock$/i,
  /\.(png|jpg|jpeg|gif|svg|ico|pdf|zip|gz|tar|mp4|mp3|woff2?)$/i,
];

const PREFERRED_FILE_PATTERNS = [
  /(^|\/)(src|app|server|backend|frontend|worker)\//i,
  /(^|\/)(index|main|app|server|routes|controller|service|config)\./i,
  /(^|\/)(package\.json|tsconfig\.json|vite\.config|docker-compose|Dockerfile|README)/i,
];

function githubHeaders() {
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "code-reviewer-app",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  return headers;
}

function shouldSkipPath(path) {
  return (
    SKIP_DIR_PATTERNS.some((pattern) => pattern.test(path)) ||
    SKIP_FILE_PATTERNS.some((pattern) => pattern.test(path))
  );
}

function isReviewableExtension(path) {
  return /\.(js|jsx|ts|tsx|py|go|rs|java|cs|cpp|c|rb|php|swift|kt|scala|json|ya?ml|toml|md|env|sh)$/i.test(
    path
  );
}

function filePriority(path) {
  let score = 0;
  if (PREFERRED_FILE_PATTERNS.some((pattern) => pattern.test(path))) score += 4;
  if (/README/i.test(path)) score += 3;
  if (/test|spec/i.test(path)) score -= 2;
  if (/\.(md|json|ya?ml|toml)$/i.test(path)) score += 1;
  return score;
}

async function fetchRepoMeta(owner, repo) {
  const res = await axios.get(`https://api.github.com/repos/${owner}/${repo}`, {
    headers: githubHeaders(),
    timeout: 15000,
  });
  const branchRes = await axios.get(
    `https://api.github.com/repos/${owner}/${repo}/branches/${encodeURIComponent(
      res.data.default_branch
    )}`,
    {
      headers: githubHeaders(),
      timeout: 15000,
      validateStatus: (status) => status < 500,
    }
  );
  return {
    owner: res.data.owner?.login || owner,
    repo: res.data.name || repo,
    branch: res.data.default_branch,
    commitSha: branchRes.status === 200 ? branchRes.data?.commit?.sha || "" : "",
  };
}

async function fetchTree(owner, repo, branch) {
  const encodedBranch = encodeURIComponent(branch);
  const res = await axios.get(
    `https://api.github.com/repos/${owner}/${repo}/git/trees/${encodedBranch}?recursive=1`,
    {
      headers: githubHeaders(),
      timeout: 15000,
      validateStatus: (status) => status < 500,
    }
  );
  if (res.status !== 200 || !Array.isArray(res.data?.tree)) {
    throw new Error("Unable to load repository tree from GitHub");
  }
  return res.data.tree.slice(0, MAX_TREE_ITEMS);
}

async function fetchFile(owner, repo, path) {
  const encodedPath = path
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/");
  const res = await axios.get(
    `https://api.github.com/repos/${owner}/${repo}/contents/${encodedPath}`,
    {
      headers: githubHeaders(),
      timeout: 15000,
      validateStatus: (status) => status < 500,
    }
  );
  if (res.status !== 200 || typeof res.data?.content !== "string") {
    return null;
  }
  return Buffer.from(res.data.content, "base64").toString("utf8");
}

async function buildRepoSnapshot(repoUrl) {
  const parsed = parseGithubUrl(repoUrl);
  if (!parsed) {
    throw new Error("Only valid GitHub repository URLs are supported.");
  }

  const meta = await fetchRepoMeta(parsed.owner, parsed.repo);
  const tree = await fetchTree(meta.owner, meta.repo, meta.branch);
  const readme = await fetchReadmeSnippet(repoUrl);

  const candidates = tree
    .filter((item) => item.type === "blob" && typeof item.path === "string")
    .filter((item) => !shouldSkipPath(item.path))
    .filter((item) => isReviewableExtension(item.path))
    .sort((a, b) => filePriority(b.path) - filePriority(a.path));

  const selected = [];
  let totalChars = readme ? Math.min(readme.length, MAX_FILE_CHARS) : 0;
  let skippedFileCount = Math.max(0, candidates.length - MAX_FILES);
  let truncated = false;

  for (const item of candidates) {
    if (selected.length >= MAX_FILES) {
      truncated = true;
      break;
    }
    const content = await fetchFile(meta.owner, meta.repo, item.path);
    if (!content || !content.trim()) {
      skippedFileCount += 1;
      continue;
    }
    const normalized = content.slice(0, MAX_FILE_CHARS);
    if (content.length > MAX_FILE_CHARS) truncated = true;
    if (totalChars + normalized.length > MAX_TOTAL_CHARS) {
      skippedFileCount += 1;
      truncated = true;
      continue;
    }
    totalChars += normalized.length;
    selected.push({
      path: item.path,
      content: normalized,
      truncated: content.length > normalized.length,
    });
  }

  const snapshotSections = [];
  if (readme) {
    snapshotSections.push(`README excerpt:\n${readme.slice(0, MAX_FILE_CHARS)}`);
  }
  for (const file of selected) {
    snapshotSections.push(`File: ${file.path}\n${file.content}`);
  }

  return {
    repoMeta: meta,
    files: selected,
    snapshotText: snapshotSections.join("\n\n"),
    ingestion: {
      selectedFileCount: selected.length,
      skippedFileCount,
      totalChars,
      truncated,
      summary: `Reviewed ${selected.length} files${readme ? " plus README context" : ""}.`,
    },
  };
}

module.exports = { buildRepoSnapshot };

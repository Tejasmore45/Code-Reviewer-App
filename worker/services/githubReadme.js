const axios = require("axios");

function parseGithubUrl(url) {
  if (!url || typeof url !== "string") return null;
  const m = url.trim().match(/github\.com\/([^/]+)\/([^/#?]+)/i);
  if (!m) return null;
  return { owner: m[1], repo: m[2].replace(/\.git$/i, "") };
}

/**
 * Fetches README body (truncated) for GitHub repos to enrich review context.
 */
async function fetchReadmeSnippet(repoUrl) {
  const parsed = parseGithubUrl(repoUrl);
  if (!parsed) return null;
  const { owner, repo } = parsed;
  const token = process.env.GITHUB_TOKEN;
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "code-reviewer-app",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  try {
    const res = await axios.get(
      `https://api.github.com/repos/${owner}/${repo}/readme`,
      {
        headers,
        validateStatus: (s) => s < 500,
        timeout: 15000,
      }
    );
    if (res.status !== 200 || !res.data?.content) {
      return null;
    }
    const raw = Buffer.from(res.data.content, "base64").toString("utf8");
    return raw.length > 8000 ? `${raw.slice(0, 8000)}\n…(truncated)` : raw;
  } catch {
    return null;
  }
}

module.exports = { fetchReadmeSnippet, parseGithubUrl };

/**
 * HTTP timeout for LLM calls. Local Ollama can exceed 2m on CPU or first load.
 * Override with LLM_TIMEOUT_MS (milliseconds).
 */
function getLlmTimeoutMs(defaultMs) {
  const raw = process.env.LLM_TIMEOUT_MS;
  if (raw === undefined || raw === "") return defaultMs;
  const n = Number.parseInt(String(raw).trim(), 10);
  return Number.isFinite(n) && n > 0 ? n : defaultMs;
}

module.exports = { getLlmTimeoutMs };

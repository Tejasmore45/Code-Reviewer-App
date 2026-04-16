const axios = require("axios");
const { getLlmTimeoutMs } = require("./timeoutMs");

async function generateReview(prompt) {
  const base =
    process.env.OLLAMA_BASE_URL?.replace(/\/$/, "") || "http://localhost:11434";
  const model = process.env.OLLAMA_MODEL || "llama3";
  const timeout = getLlmTimeoutMs(600000);
  const response = await axios.post(
    `${base}/api/generate`,
    {
      model,
      prompt,
      stream: false,
    },
    { timeout }
  );
  const text = response.data?.response;
  if (typeof text !== "string") {
    throw new Error("Ollama returned an unexpected response shape");
  }
  return text;
}

module.exports = { generateReview };

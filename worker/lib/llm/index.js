const ollama = require("./ollama");
const openai = require("./openai");

async function generateReview(prompt) {
  const provider = (process.env.LLM_PROVIDER || "ollama").toLowerCase();
  if (provider === "openai") {
    return openai.generateReview(prompt);
  }
  return ollama.generateReview(prompt);
}

module.exports = { generateReview };

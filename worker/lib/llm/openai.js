const axios = require("axios");
const { getLlmTimeoutMs } = require("./timeoutMs");

async function generateReview(prompt) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) {
    throw new Error("OPENAI_API_KEY is not set");
  }
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
  const response = await axios.post(
    "https://api.openai.com/v1/chat/completions",
    {
      model,
      messages: [
        {
          role: "user",
          content: prompt,
        },
      ],
      temperature: 0.3,
    },
    {
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      timeout: getLlmTimeoutMs(180000),
    }
  );
  const text = response.data?.choices?.[0]?.message?.content;
  if (typeof text !== "string") {
    throw new Error("OpenAI returned an unexpected response shape");
  }
  return text;
}

module.exports = { generateReview };

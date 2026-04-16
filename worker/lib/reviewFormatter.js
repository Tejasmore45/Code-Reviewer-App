function safeArray(value) {
  return Array.isArray(value) ? value : [];
}

function normalizeFindings(rawFindings) {
  return safeArray(rawFindings)
    .map((finding) => ({
      severity: ["critical", "high", "medium", "low"].includes(finding?.severity)
        ? finding.severity
        : "medium",
      category: [
        "bugs",
        "security",
        "performance",
        "maintainability",
        "best_practices",
      ].includes(finding?.category)
        ? finding.category
        : "maintainability",
      filePath:
        typeof finding?.filePath === "string" && finding.filePath.trim()
          ? finding.filePath.trim()
          : undefined,
      line:
        Number.isFinite(Number(finding?.line)) && Number(finding.line) > 0
          ? Number(finding.line)
          : undefined,
      title:
        typeof finding?.title === "string" && finding.title.trim()
          ? finding.title.trim()
          : "Untitled finding",
      summary:
        typeof finding?.summary === "string" && finding.summary.trim()
          ? finding.summary.trim()
          : "No summary provided.",
      recommendation:
        typeof finding?.recommendation === "string" &&
        finding.recommendation.trim()
          ? finding.recommendation.trim()
          : "No recommendation provided.",
    }))
    .filter((finding) => finding.title && finding.summary);
}

function extractJsonObject(text) {
  if (typeof text !== "string") return null;
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced?.[1] || text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    return null;
  }
}

function buildMarkdownReport({
  sourceType,
  language,
  repoUrl,
  repoMeta,
  ingestion,
  summary,
  findings,
}) {
  const lines = [
    "# Review Summary",
    "",
    summary || "The review completed successfully.",
    "",
    "## Context",
    "",
    `- Source: ${sourceType}`,
    `- Language: ${language}`,
  ];

  if (repoUrl) lines.push(`- Repository: ${repoUrl}`);
  if (repoMeta?.branch) lines.push(`- Default branch: ${repoMeta.branch}`);
  if (ingestion?.selectedFileCount) {
    lines.push(
      `- Repository snapshot: ${ingestion.selectedFileCount} files reviewed, ${ingestion.skippedFileCount || 0} skipped`
    );
  }
  if (ingestion?.truncated) lines.push("- Snapshot limits were applied");

  lines.push("", "## Findings", "");

  if (!findings.length) {
    lines.push("No concrete findings were identified from the available input.");
    return lines.join("\n");
  }

  for (const finding of findings) {
    const location = finding.filePath
      ? ` (${finding.filePath}${finding.line ? `:${finding.line}` : ""})`
      : "";
    lines.push(
      `### [${finding.severity.toUpperCase()}] ${finding.title}${location}`,
      "",
      `- Category: ${finding.category}`,
      `- Why it matters: ${finding.summary}`,
      `- Recommendation: ${finding.recommendation}`,
      ""
    );
  }

  return lines.join("\n");
}

function parseReviewResponse(text, fallbackContext) {
  const parsed = extractJsonObject(text);
  if (!parsed) {
    return {
      findings: [],
      reportMarkdown:
        typeof text === "string" && text.trim()
          ? text
          : buildMarkdownReport({
              ...fallbackContext,
              summary:
                "The model returned an unstructured response, so this report is shown as plain text.",
              findings: [],
            }),
      parseDegraded: true,
    };
  }

  const findings = normalizeFindings(parsed.findings);
  const summary =
    typeof parsed.summary === "string" && parsed.summary.trim()
      ? parsed.summary.trim()
      : "Review completed.";
  const notes = safeArray(parsed.notes)
    .filter((note) => typeof note === "string" && note.trim())
    .map((note) => note.trim());

  return {
    findings,
    reportMarkdown: buildMarkdownReport({
      ...fallbackContext,
      summary: notes.length ? `${summary}\n\nAdditional notes:\n- ${notes.join("\n- ")}` : summary,
      findings,
    }),
    parseDegraded: false,
  };
}

module.exports = {
  buildMarkdownReport,
  parseReviewResponse,
};

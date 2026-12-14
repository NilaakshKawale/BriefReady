import type { EditableBrief } from "../types";

export function formatBriefAsMarkdown(brief: EditableBrief, selectedQuestions: string[]): string {
  const lines: string[] = [
    "# Project Brief",
    "",
    "## Project Summary",
    brief.project_summary,
    "",
    "## Confirmed Scope",
    ...brief.confirmed_scope.map((item) => `- ${item}`),
    "",
    "## Deliverables",
    ...brief.deliverables.map((item) => `- ${item}`),
    "",
    `## Timeline\n${brief.timeline}`,
    "",
    `## Budget\n${brief.budget}`,
    "",
    `## Content & Responsibilities\n${brief.content_and_responsibilities}`,
    "",
    "## Assumptions to Confirm",
    ...brief.assumptions.map((item) => `- ${item}`),
  ];

  if (selectedQuestions.length > 0) {
    lines.push("", "## Client Clarification Questions");
    selectedQuestions.forEach((q, idx) => {
      lines.push(`${idx + 1}. ${q}`);
    });
  }

  return lines.join("\n");
}

export function formatBriefAsEmail(
  brief: EditableBrief,
  selectedQuestions: string[],
  shareUrl?: string
): { subject: string; body: string } {
  const subject = "Project Brief & Quick Clarification Questions";
  const lines: string[] = [
    "Hi there,",
    "",
    "Thank you for sharing your project request! I put together a structured summary of what is confirmed so far, along with a few quick questions so I can give you an accurate quote and timeline.",
    "",
    "PROJECT SUMMARY",
    brief.project_summary,
    "",
    "CONFIRMED SCOPE & DELIVERABLES",
    ...brief.confirmed_scope.map((item) => `• ${item}`),
    ...brief.deliverables.map((item) => `• Deliverable: ${item}`),
    "",
    `TIMELINE: ${brief.timeline}`,
    `BUDGET: ${brief.budget}`,
    `CONTENT & ASSETS: ${brief.content_and_responsibilities}`,
  ];

  if (selectedQuestions.length > 0) {
    lines.push("", "QUESTIONS TO CONFIRM");
    selectedQuestions.forEach((q, idx) => {
      lines.push(`${idx + 1}. ${q}`);
    });
  }

  if (shareUrl) {
    lines.push("", `You can also reply directly using this clarification link:\n${shareUrl}`);
  }

  lines.push("", "Looking forward to your thoughts!", "Best regards,");
  return { subject, body: lines.join("\n") };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function exportBriefAsPdf(
  brief: EditableBrief,
  selectedQuestions: string[],
  projectTypeLabel: string
): boolean {
  const popup = window.open("", "_blank", "width=900,height=700");
  if (!popup) return false;

  const listHtml = (items: string[]) =>
    items
      .filter((i) => i.trim())
      .map((item) => `<li>${escapeHtml(item)}</li>`)
      .join("") || "<li>None specified</li>";

  const questionsHtml = selectedQuestions.length
    ? `<section>
        <h2>Client Clarification Questions</h2>
        <ol>${selectedQuestions.map((q) => `<li>${escapeHtml(q)}</li>`).join("")}</ol>
      </section>`
    : "";

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Project Brief — BriefReady</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; max-width: 760px; margin: 36px auto; padding: 0 24px; line-height: 1.55; }
    header { border-bottom: 2px solid #0f766e; padding-bottom: 12px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: baseline; }
    h1 { margin: 0; font-size: 24px; color: #0f172a; }
    .badge { font-size: 12px; font-weight: 600; color: #0f766e; background: #f0fdfa; border: 1px solid #99f6e4; padding: 3px 10px; border-radius: 999px; }
    h2 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.05em; color: #0f766e; margin: 18px 0 6px; }
    p, li { font-size: 14px; color: #334155; }
    ul, ol { margin: 6px 0 0 18px; padding: 0; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 12px; }
    .box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; }
    footer { margin-top: 28px; padding-top: 12px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #64748b; }
    @media print { body { margin: 16px auto; } }
  </style>
</head>
<body>
  <header>
    <h1>Project Brief</h1>
    <span class="badge">${escapeHtml(projectTypeLabel)}</span>
  </header>
  <section>
    <h2>Project Summary</h2>
    <p>${escapeHtml(brief.project_summary)}</p>
  </section>
  <div class="grid">
    <div class="box">
      <h2>Confirmed Scope</h2>
      <ul>${listHtml(brief.confirmed_scope)}</ul>
    </div>
    <div class="box">
      <h2>Deliverables</h2>
      <ul>${listHtml(brief.deliverables)}</ul>
    </div>
  </div>
  <div class="grid">
    <div class="box">
      <h2>Timeline</h2>
      <p>${escapeHtml(brief.timeline)}</p>
    </div>
    <div class="box">
      <h2>Budget</h2>
      <p>${escapeHtml(brief.budget)}</p>
    </div>
  </div>
  <section>
    <h2>Content & Responsibilities</h2>
    <p>${escapeHtml(brief.content_and_responsibilities)}</p>
  </section>
  <section>
    <h2>Assumptions to Confirm</h2>
    <ul>${listHtml(brief.assumptions)}</ul>
  </section>
  ${questionsHtml}
  <footer>Generated with BriefReady • Review all assumptions before final sign-off.</footer>
  <script>window.onload = () => { window.focus(); window.print(); };</script>
</body>
</html>`;

  popup.document.open();
  popup.document.write(html);
  popup.document.close();
  return true;
}

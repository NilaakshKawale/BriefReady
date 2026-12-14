import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  ExternalLink,
  FileDown,
  FileText,
  HelpCircle,
  Link2,
  Loader2,
  Mail,
  Moon,
  Quote,
  RefreshCw,
  Sparkles,
  Sun,
  XCircle,
} from "lucide-react";
import { ClientShareView } from "./components/ClientShareView";
import { PixelBatLoader } from "./components/PixelBatLoader";
import { WorkspaceHistoryPanel } from "./components/WorkspaceHistoryPanel";
import { PROJECT_TYPE_OPTIONS, SAMPLE_REQUESTS } from "./samples";
import type {
  AnalyzeResponse,
  BriefAnalysis,
  EditableBrief,
  HealthStatus,
  HistoryEntryDetail,
  ProjectType,
  ProviderChoice,
  ShareCreateResponse,
  ShareStatusResponse,
} from "./types";
import { exportBriefAsPdf, formatBriefAsEmail, formatBriefAsMarkdown } from "./utils/exports";

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

function getInitialDarkMode(): boolean {
  try {
    const saved = localStorage.getItem("briefready_theme");
    if (saved === "dark") return true;
    if (saved === "light") return false;
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
  } catch {
    return false;
  }
}

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(getInitialDarkMode);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
    try {
      localStorage.setItem("briefready_theme", darkMode ? "dark" : "light");
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  const shareMatch = window.location.pathname.match(/^\/share\/([^/]+)$/);
  if (shareMatch) {
    return (
      <ClientShareView
        token={shareMatch[1]}
        apiBase={API_BASE}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((prev) => !prev)}
      />
    );
  }

  const [rawRequest, setRawRequest] = useState(SAMPLE_REQUESTS[0].text);
  const [projectType, setProjectType] = useState<ProjectType>(SAMPLE_REQUESTS[0].projectType);
  const [provider, setProvider] = useState<ProviderChoice>("auto");
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [analysis, setAnalysis] = useState<BriefAnalysis | null>(null);
  const [providerUsed, setProviderUsed] = useState<string | null>(null);
  const [editableBrief, setEditableBrief] = useState<EditableBrief | null>(null);
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<number[]>([]);
  const [copiedTarget, setCopiedTarget] = useState<"brief" | "questions" | "email" | "share" | null>(
    null
  );

  // Shareable client link state
  const [shareExpiresHours, setShareExpiresHours] = useState(72);
  const [shareInfo, setShareInfo] = useState<ShareCreateResponse | null>(null);
  const [shareStatus, setShareStatus] = useState<ShareStatusResponse | null>(null);
  const [shareLoading, setShareLoading] = useState(false);

  useEffect(() => {
    fetch(`${API_BASE}/api/health`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: HealthStatus | null) => {
        setHealth(data);
        if (data && !data.providers.gemini && !data.providers.adaption) {
          setProvider("demo");
        }
      })
      .catch(() => setHealth(null));
  }, []);

  async function handleAnalyze() {
    if (rawRequest.trim().length < 10) {
      setError("Please paste at least 10 characters of a client project request.");
      return;
    }

    setLoading(true);
    setError(null);
    setShareInfo(null);
    setShareStatus(null);

    try {
      const response = await fetch(`${API_BASE}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          raw_request: rawRequest,
          provider,
          project_type: projectType,
        }),
      });

      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.detail || "Failed to analyze request.");
      }

      const typed = payload as AnalyzeResponse;
      setAnalysis(typed.analysis);
      setProviderUsed(typed.provider_used);
      setEditableBrief(typed.analysis.brief);
      setSelectedQuestionIds(typed.analysis.questions.map((q) => q.priority));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unexpected error occurred.");
    } finally {
      setLoading(false);
    }
  }

  function updateBriefListField(
    field: "confirmed_scope" | "deliverables" | "assumptions",
    rawText: string
  ) {
    if (!editableBrief) return;
    setEditableBrief({
      ...editableBrief,
      [field]: rawText.split("\n"),
    });
  }

  function toggleQuestion(priority: number) {
    setSelectedQuestionIds((prev) =>
      prev.includes(priority) ? prev.filter((id) => id !== priority) : [...prev, priority]
    );
  }

  function getSelectedQuestionTexts(): string[] {
    if (!analysis) return [];
    return analysis.questions
      .filter((q) => selectedQuestionIds.includes(q.priority))
      .sort((a, b) => a.priority - b.priority)
      .map((q) => q.question);
  }

  function getShareUrl(): string | undefined {
    if (!shareInfo) return undefined;
    return `${window.location.origin}${shareInfo.share_path}`;
  }

  async function copyToClipboard(target: "brief" | "questions" | "email" | "share") {
    if (target === "share") {
      const url = getShareUrl();
      if (!url) return;
      await navigator.clipboard.writeText(url);
      setCopiedTarget("share");
      setTimeout(() => setCopiedTarget(null), 2000);
      return;
    }
    if (!editableBrief) return;
    const questions = getSelectedQuestionTexts();
    let content = "";
    if (target === "questions") {
      content = questions.map((q, i) => `${i + 1}. ${q}`).join("\n");
    } else if (target === "email") {
      const email = formatBriefAsEmail(editableBrief, questions, getShareUrl());
      content = `Subject: ${email.subject}\n\n${email.body}`;
    } else {
      content = formatBriefAsMarkdown(editableBrief, questions);
    }

    await navigator.clipboard.writeText(content);
    setCopiedTarget(target);
    setTimeout(() => setCopiedTarget(null), 2000);
  }

  function downloadMarkdown() {
    if (!editableBrief) return;
    const markdown = formatBriefAsMarkdown(editableBrief, getSelectedQuestionTexts());
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "project-brief.md";
    link.click();
    URL.revokeObjectURL(url);
  }

  function handleExportPdf() {
    if (!editableBrief) return;
    const label = PROJECT_TYPE_OPTIONS.find((opt) => opt.id === projectType)?.label ?? "Project";
    const ok = exportBriefAsPdf(editableBrief, getSelectedQuestionTexts(), label);
    if (!ok) {
      setError("Pop-up blocked. Please allow pop-ups to open the print-ready PDF view.");
    }
  }

  function handleOpenMailto() {
    if (!editableBrief) return;
    const email = formatBriefAsEmail(editableBrief, getSelectedQuestionTexts(), getShareUrl());
    const mailto = `mailto:?subject=${encodeURIComponent(email.subject)}&body=${encodeURIComponent(
      email.body
    )}`;
    window.location.href = mailto;
  }

  async function handleCreateShareLink() {
    if (!editableBrief || !analysis) return;
    setShareLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/shares`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brief: editableBrief,
          questions: analysis.questions,
          selected_question_ids: selectedQuestionIds,
          expires_in_hours: shareExpiresHours,
        }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.detail || "Could not create share link.");
      setShareInfo(payload as ShareCreateResponse);
      setShareStatus(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create share link.");
    } finally {
      setShareLoading(false);
    }
  }

  async function handleCheckShareReply() {
    if (!shareInfo) return;
    setShareLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/shares/${shareInfo.token}/status`);
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.detail || "Could not check share status.");
      const status = payload as ShareStatusResponse;
      setShareStatus(status);
      if (status.submitted_at) {
        setEditableBrief(status.updated_brief);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to check client reply.");
    } finally {
      setShareLoading(false);
    }
  }

  function handleLoadHistoryEntry(entry: HistoryEntryDetail) {
    setRawRequest(entry.raw_request);
    setProjectType(entry.project_type);
    setAnalysis(entry.analysis);
    setEditableBrief(entry.brief);
    setProviderUsed(entry.provider_used);
    setSelectedQuestionIds(entry.analysis.questions.map((q) => q.priority));
    setShareInfo(null);
    setShareStatus(null);
  }

  const activeTemplateHint =
    PROJECT_TYPE_OPTIONS.find((opt) => opt.id === projectType)?.hint ?? "";
  const adaptionModel = health?.models?.adaption;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      {loading && <PixelBatLoader />}
      <div className={loading ? "pointer-events-none select-none blur-sm transition-all" : "transition-all"}>
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-white">
                <FileText className="h-4 w-4" />
              </span>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                BriefReady
              </h1>
            </div>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
              Turn unclear project requests into clear, actionable briefs.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`rounded-full px-2.5 py-1 font-medium ${
                health?.providers.gemini
                  ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800"
                  : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
              }`}
            >
              Google GenAI {health?.providers.gemini ? "Ready" : "Key Needed"}
            </span>
            <span
              className={`rounded-full px-2.5 py-1 font-medium ${
                health?.providers.adaption
                  ? "bg-teal-50 text-teal-700 ring-1 ring-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:ring-teal-800"
                  : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
              }`}
            >
              Adaption Labs {health?.providers.adaption ? "Ready" : "Key Needed"}
              {adaptionModel && adaptionModel.startsWith("stack:") ? ` (${adaptionModel})` : ""}
            </span>
            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              aria-label="Toggle dark mode"
              title={darkMode ? "Switch to light mode" : "Switch to dark mode"}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {darkMode ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5" />}
              {darkMode ? "Light" : "Dark"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        {/* Stage 1: Input & Project-Type Template */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label
              htmlFor="request-input"
              className="text-sm font-semibold text-slate-800 dark:text-slate-100"
            >
              1. Paste Client Project Request (Email, Chat, or Form)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-500 dark:text-slate-400">Samples:</span>
              {SAMPLE_REQUESTS.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => {
                    setRawRequest(sample.text);
                    setProjectType(sample.projectType);
                  }}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Project Template:
            </span>
            {PROJECT_TYPE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setProjectType(opt.id)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  projectType === opt.id
                    ? "bg-teal-700 text-white"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                }`}
              >
                {opt.label}
              </button>
            ))}
            <span className="text-xs text-slate-500 dark:text-slate-400">{activeTemplateHint}</span>
          </div>

          <textarea
            id="request-input"
            rows={5}
            value={rawRequest}
            onChange={(e) => setRawRequest(e.target.value)}
            placeholder="Paste an email, Slack message, or proposal request here..."
            className="mt-3 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder-slate-500"
          />

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Stateless by default: requests are analyzed in memory unless you opt in to Workspace
              History or generate a client link.
            </p>

            <div className="flex items-center gap-3">
              <select
                aria-label="AI Provider"
                value={provider}
                onChange={(e) => setProvider(e.target.value as ProviderChoice)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >
                <option value="auto">Auto (Gemini + Adaption fallback)</option>
                <option value="gemini">Google GenAI only</option>
                <option value="adaption">Adaption Labs only</option>
                <option value="demo">Demo (Offline, no API key needed)</option>
              </select>

              <button
                type="button"
                onClick={handleAnalyze}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Analyzing...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Analyze Request
                  </>
                )}
              </button>
            </div>
          </div>

          {error && (
            <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
              {error}
            </div>
          )}
        </section>

        {/* Stages 2-5: Classification, Brief, Questions */}
        {!loading && analysis && editableBrief && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>
                AI suggestions require human review before sending commitments to a client.
              </span>
              <span className="rounded-md bg-slate-200/70 px-2 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                Engine: {providerUsed} • Template:{" "}
                {PROJECT_TYPE_OPTIONS.find((o) => o.id === (analysis.project_type ?? projectType))
                  ?.label ?? "General"}
              </span>
            </div>

            {/* Confirmed / Unclear / Missing Grid */}
            <section className="grid gap-4 lg:grid-cols-3">
              {/* Confirmed */}
              <div className="rounded-xl border border-emerald-200 bg-white p-4 shadow-xs dark:border-emerald-900/70 dark:bg-slate-900">
                <div className="flex items-center gap-2 border-b border-emerald-100 pb-2.5 dark:border-emerald-900/60">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                  <h2 className="font-semibold text-slate-900 dark:text-white">
                    Confirmed ({analysis.confirmed.length})
                  </h2>
                </div>
                <div className="mt-3 space-y-3">
                  {analysis.confirmed.length === 0 ? (
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      No concrete details stated yet.
                    </p>
                  ) : (
                    analysis.confirmed.map((item, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg bg-emerald-50/60 p-3 dark:bg-emerald-950/40"
                      >
                        <span className="text-[11px] font-semibold tracking-wide text-emerald-700 uppercase dark:text-emerald-400">
                          {item.category}
                        </span>
                        <p className="mt-0.5 text-sm font-medium text-slate-900 dark:text-slate-100">
                          {item.detail}
                        </p>
                        <div className="mt-2 flex items-start gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                          <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                          <span className="italic">"{item.source_quote}"</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Unclear */}
              <div className="rounded-xl border border-amber-200 bg-white p-4 shadow-xs dark:border-amber-900/70 dark:bg-slate-900">
                <div className="flex items-center gap-2 border-b border-amber-100 pb-2.5 dark:border-amber-900/60">
                  <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                  <h2 className="font-semibold text-slate-900 dark:text-white">
                    Unclear ({analysis.unclear.length})
                  </h2>
                </div>
                <div className="mt-3 space-y-3">
                  {analysis.unclear.length === 0 ? (
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      No vague wording detected.
                    </p>
                  ) : (
                    analysis.unclear.map((item, idx) => (
                      <div key={idx} className="rounded-lg bg-amber-50/70 p-3 dark:bg-amber-950/35">
                        <p className="text-sm font-semibold text-amber-900 dark:text-amber-300">
                          "{item.phrase}"
                        </p>
                        <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">
                          {item.reason}
                        </p>
                        <p className="mt-1.5 text-xs font-medium text-amber-800 dark:text-amber-400">
                          Clarify: {item.suggested_clarification}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Missing */}
              <div className="rounded-xl border border-rose-200 bg-white p-4 shadow-xs dark:border-rose-900/70 dark:bg-slate-900">
                <div className="flex items-center gap-2 border-b border-rose-100 pb-2.5 dark:border-rose-900/60">
                  <XCircle className="h-5 w-5 text-rose-600 dark:text-rose-400" />
                  <h2 className="font-semibold text-slate-900 dark:text-white">
                    Missing ({analysis.missing.length})
                  </h2>
                </div>
                <div className="mt-3 space-y-3">
                  {analysis.missing.length === 0 ? (
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      All template project fields provided.
                    </p>
                  ) : (
                    analysis.missing.map((item, idx) => (
                      <div key={idx} className="rounded-lg bg-rose-50/60 p-3 dark:bg-rose-950/35">
                        <p className="text-sm font-semibold text-rose-900 dark:text-rose-300">
                          {item.field}
                        </p>
                        <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">
                          {item.impact}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </section>

            {/* Editable Brief + Prioritized Questions */}
            <section className="grid gap-6 lg:grid-cols-12">
              {/* Editable Brief */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Editable Project Brief
                  </h2>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => copyToClipboard("brief")}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      {copiedTarget === "brief" ? (
                        <ClipboardCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedTarget === "brief" ? "Copied!" : "Markdown"}
                    </button>
                    <button
                      type="button"
                      onClick={() => copyToClipboard("email")}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      {copiedTarget === "email" ? (
                        <ClipboardCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Mail className="h-3.5 w-3.5" />
                      )}
                      {copiedTarget === "email" ? "Copied!" : "Copy Email"}
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenMailto}
                      title="Open in default email client"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Email Draft
                    </button>
                    <button
                      type="button"
                      onClick={handleExportPdf}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-teal-700 bg-teal-50 px-2.5 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-100 dark:border-teal-700 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-900/60"
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      Export PDF
                    </button>
                    <button
                      type="button"
                      onClick={downloadMarkdown}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-teal-700 dark:hover:bg-teal-600"
                    >
                      <Download className="h-3.5 w-3.5" />
                      .md
                    </button>
                  </div>
                </div>

                <div className="mt-4 space-y-4 text-sm">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 uppercase dark:text-slate-400">
                      Project Summary
                    </label>
                    <textarea
                      rows={2}
                      value={editableBrief.project_summary}
                      onChange={(e) =>
                        setEditableBrief({ ...editableBrief, project_summary: e.target.value })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 uppercase dark:text-slate-400">
                        Confirmed Scope (one per line)
                      </label>
                      <textarea
                        rows={4}
                        value={editableBrief.confirmed_scope.join("\n")}
                        onChange={(e) => updateBriefListField("confirmed_scope", e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 uppercase dark:text-slate-400">
                        Deliverables (one per line)
                      </label>
                      <textarea
                        rows={4}
                        value={editableBrief.deliverables.join("\n")}
                        onChange={(e) => updateBriefListField("deliverables", e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 uppercase dark:text-slate-400">
                        Timeline
                      </label>
                      <input
                        type="text"
                        value={editableBrief.timeline}
                        onChange={(e) =>
                          setEditableBrief({ ...editableBrief, timeline: e.target.value })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 uppercase dark:text-slate-400">
                        Budget
                      </label>
                      <input
                        type="text"
                        value={editableBrief.budget}
                        onChange={(e) =>
                          setEditableBrief({ ...editableBrief, budget: e.target.value })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 uppercase dark:text-slate-400">
                      Content & Responsibilities
                    </label>
                    <textarea
                      rows={2}
                      value={editableBrief.content_and_responsibilities}
                      onChange={(e) =>
                        setEditableBrief({
                          ...editableBrief,
                          content_and_responsibilities: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 uppercase dark:text-slate-400">
                      Assumptions to Confirm (one per line)
                    </label>
                    <textarea
                      rows={3}
                      value={editableBrief.assumptions.join("\n")}
                      onChange={(e) => updateBriefListField("assumptions", e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                </div>
              </div>

              {/* Prioritized Questions + Shareable Client Link */}
              <div className="space-y-4 lg:col-span-5">
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <HelpCircle className="h-5 w-5 text-teal-700 dark:text-teal-400" />
                      <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                        Prioritized Client Questions
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyToClipboard("questions")}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      {copiedTarget === "questions" ? (
                        <ClipboardCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedTarget === "questions" ? "Copied!" : "Copy Questions"}
                    </button>
                  </div>

                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    Ordered by impact on scope and schedule. Uncheck any you don't need to send.
                  </p>

                  <div className="mt-4 space-y-3">
                    {[...analysis.questions]
                      .sort((a, b) => a.priority - b.priority)
                      .map((q) => {
                        const checked = selectedQuestionIds.includes(q.priority);
                        return (
                          <label
                            key={q.priority}
                            className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition ${
                              checked
                                ? "border-teal-200 bg-teal-50/40 dark:border-teal-800/70 dark:bg-teal-950/30"
                                : "border-slate-200 bg-slate-50 opacity-60 dark:border-slate-800 dark:bg-slate-950/50"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleQuestion(q.priority)}
                              className="mt-1 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600 dark:border-slate-600 dark:bg-slate-800"
                            />
                            <div className="flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-teal-800 dark:text-teal-400">
                                  Priority #{q.priority}
                                </span>
                                <span className="rounded bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700">
                                  {q.maps_to}
                                </span>
                              </div>
                              <p className="mt-1 text-sm text-slate-800 dark:text-slate-200">
                                {q.question}
                              </p>
                            </div>
                          </label>
                        );
                      })}
                  </div>
                </div>

                {/* Shareable Client Clarification Link */}
                <div className="rounded-xl border border-teal-200 bg-white p-4 shadow-xs dark:border-teal-900/70 dark:bg-slate-900">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Link2 className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Shareable Client Clarification Link
                      </h3>
                    </div>
                    <select
                      aria-label="Link expiration"
                      value={shareExpiresHours}
                      onChange={(e) => setShareExpiresHours(Number(e.target.value))}
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                    >
                      <option value={24}>Expires in 24h</option>
                      <option value={72}>Expires in 72h</option>
                      <option value={168}>Expires in 7d</option>
                    </select>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Clients answer selected questions directly—automatically updating your brief.
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCreateShareLink}
                      disabled={shareLoading}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                    >
                      <Link2 className="h-3.5 w-3.5" />
                      {shareInfo ? "Regenerate Link" : "Generate Client Link"}
                    </button>

                    {shareInfo && (
                      <button
                        type="button"
                        onClick={handleCheckShareReply}
                        disabled={shareLoading}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Sync Client Reply
                      </button>
                    )}
                  </div>

                  {shareInfo && (
                    <div className="mt-3 rounded-lg bg-slate-50 p-2.5 text-xs dark:bg-slate-950/60">
                      <div className="flex items-center justify-between gap-2">
                        <a
                          href={shareInfo.share_path}
                          target="_blank"
                          rel="noreferrer"
                          className="truncate font-medium text-teal-700 underline dark:text-teal-400"
                        >
                          {getShareUrl()}
                        </a>
                        <button
                          type="button"
                          onClick={() => copyToClipboard("share")}
                          className="shrink-0 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          {copiedTarget === "share" ? "Copied!" : "Copy Link"}
                        </button>
                      </div>
                      {shareStatus && (
                        <p className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                          {shareStatus.submitted_at
                            ? `Client (${shareStatus.client_name || "Client"}) replied at ${new Date(
                                shareStatus.submitted_at
                              ).toLocaleString()} — brief updated!`
                            : "Waiting for client response..."}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </section>
          </>
        )}

        {/* Opt-In Workspace History */}
        <WorkspaceHistoryPanel
          apiBase={API_BASE}
          canSave={Boolean(analysis && editableBrief)}
          projectType={projectType}
          rawRequest={rawRequest}
          providerUsed={providerUsed}
          analysis={analysis}
          editableBrief={editableBrief}
          onLoadEntry={handleLoadHistoryEntry}
        />
      </main>
      </div>
    </div>
  );
}

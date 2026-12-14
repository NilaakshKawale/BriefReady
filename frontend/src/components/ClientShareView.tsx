import { useEffect, useState } from "react";
import { CheckCircle2, Clock, FileText, Loader2, Send } from "lucide-react";
import type { SharePublicView, ShareStatusResponse } from "../types";

interface ClientShareViewProps {
  token: string;
  apiBase: string;
}

export function ClientShareView({ token, apiBase }: ClientShareViewProps) {
  const [data, setData] = useState<SharePublicView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [clientName, setClientName] = useState("");
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    fetch(`${apiBase}/api/shares/${token}`)
      .then(async (res) => {
        if (!res.ok) {
          const payload = await res.json().catch(() => ({}));
          throw new Error(payload.detail || "Clarification link not found.");
        }
        return res.json() as Promise<SharePublicView>;
      })
      .then((view) => {
        setData(view);
        setClientName(view.client_name || "");
        const initial: Record<number, string> = {};
        view.questions.forEach((q) => {
          initial[q.priority] = q.answer || "";
        });
        setAnswers(initial);
        if (view.submitted_at) setSubmitted(true);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load link."))
      .finally(() => setLoading(false));
  }, [apiBase, token]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`${apiBase}/api/shares/${token}/reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ client_name: clientName, answers }),
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.detail || "Could not submit answers.");
      }
      const status = payload as ShareStatusResponse;
      setData((prev) => (prev ? { ...prev, brief: status.updated_brief, submitted_at: status.submitted_at } : prev));
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submission failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-white">
              <FileText className="h-4 w-4" />
            </span>
            <div>
              <h1 className="text-lg font-bold text-slate-900">BriefReady Client Clarification</h1>
              <p className="text-xs text-slate-500">
                {data?.freelancer_name ? `Shared by ${data.freelancer_name}` : "Review brief & answer quick questions"}
              </p>
            </div>
          </div>
          {data && (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
              <Clock className="h-3.5 w-3.5" />
              {data.is_expired ? "Expired" : `Expires ${new Date(data.expires_at).toLocaleString()}`}
            </span>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6">
        {loading && (
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading clarification brief...
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {data && (
          <>
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-base font-semibold text-slate-900">Provisional Project Brief</h2>
              <p className="mt-2 text-sm text-slate-700">{data.brief.project_summary}</p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2 text-sm">
                <div className="rounded-lg bg-slate-50 p-3">
                  <h3 className="text-xs font-semibold uppercase text-slate-500">Confirmed Scope</h3>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-700">
                    {data.brief.confirmed_scope.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-lg bg-slate-50 p-3 space-y-2">
                  <div>
                    <span className="text-xs font-semibold uppercase text-slate-500">Timeline: </span>
                    <span className="text-slate-800">{data.brief.timeline}</span>
                  </div>
                  <div>
                    <span className="text-xs font-semibold uppercase text-slate-500">Budget: </span>
                    <span className="text-slate-800">{data.brief.budget}</span>
                  </div>
                  <div>
                    <span className="text-xs font-semibold uppercase text-slate-500">Content: </span>
                    <span className="text-slate-800">{data.brief.content_and_responsibilities}</span>
                  </div>
                </div>
              </div>
            </section>

            <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <h2 className="text-base font-semibold text-slate-900">
                  Quick Questions ({data.questions.length})
                </h2>
                {submitted && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Answers saved & brief updated
                  </span>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600">
                  Your Name (optional)
                </label>
                <input
                  type="text"
                  value={clientName}
                  disabled={data.is_expired}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="e.g., Alex Morgan"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none disabled:bg-slate-100"
                />
              </div>

              <div className="space-y-4">
                {data.questions.map((q) => (
                  <div key={q.priority} className="rounded-lg border border-slate-200 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-teal-800">Question #{q.priority}</span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        {q.maps_to}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-medium text-slate-900">{q.question}</p>
                    <textarea
                      rows={2}
                      disabled={data.is_expired}
                      value={answers[q.priority] ?? ""}
                      onChange={(e) => setAnswers({ ...answers, [q.priority]: e.target.value })}
                      placeholder="Type your answer here..."
                      className="mt-2 w-full rounded-lg border border-slate-300 p-2 text-sm focus:border-teal-600 focus:outline-none disabled:bg-slate-100"
                    />
                  </div>
                ))}
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={data.is_expired || submitting}
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  {submitted ? "Update Answers" : "Submit Clarifications"}
                </button>
              </div>
            </form>
          </>
        )}
      </main>
    </div>
  );
}

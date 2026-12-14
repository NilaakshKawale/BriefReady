import { useState } from "react";
import { History, KeyRound, Lock, Save, Trash2, Upload } from "lucide-react";
import type {
  BriefAnalysis,
  EditableBrief,
  HistoryEntryDetail,
  HistoryEntrySummary,
  ProjectType,
} from "../types";

interface WorkspaceHistoryPanelProps {
  apiBase: string;
  canSave: boolean;
  projectType: ProjectType;
  rawRequest: string;
  providerUsed: string | null;
  analysis: BriefAnalysis | null;
  editableBrief: EditableBrief | null;
  onLoadEntry: (entry: HistoryEntryDetail) => void;
}

export function WorkspaceHistoryPanel({
  apiBase,
  canSave,
  projectType,
  rawRequest,
  providerUsed,
  analysis,
  editableBrief,
  onLoadEntry,
}: WorkspaceHistoryPanelProps) {
  const [optIn, setOptIn] = useState(false);
  const [workspaceKey, setWorkspaceKey] = useState("");
  const [title, setTitle] = useState("");
  const [entries, setEntries] = useState<HistoryEntrySummary[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function refreshHistory(key = workspaceKey) {
    if (key.trim().length < 3) {
      setStatusMsg("Enter a workspace key (3+ characters) to load saved briefs.");
      return;
    }
    setLoading(true);
    setStatusMsg(null);
    try {
      const res = await fetch(`${apiBase}/api/history`, {
        headers: { "X-Workspace-Key": key.trim() },
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.detail || "Failed to load history.");
      setEntries(payload as HistoryEntrySummary[]);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not load history.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveVersion() {
    if (!analysis || !editableBrief || !providerUsed) return;
    if (workspaceKey.trim().length < 3) {
      setStatusMsg("Enter a workspace key (3+ characters) first.");
      return;
    }
    const cleanTitle = title.trim() || editableBrief.project_summary.slice(0, 60) || "Untitled Brief";
    setLoading(true);
    setStatusMsg(null);
    try {
      const res = await fetch(`${apiBase}/api/history`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspace_key: workspaceKey.trim(),
          title: cleanTitle,
          project_type: projectType,
          raw_request: rawRequest,
          provider_used: providerUsed,
          analysis,
          brief: editableBrief,
        }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.detail || "Failed to save brief.");
      const saved = payload as HistoryEntrySummary;
      setStatusMsg(`Saved "${saved.title}" (v${saved.version}).`);
      await refreshHistory(workspaceKey);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleLoad(entryId: string) {
    setLoading(true);
    try {
      const res = await fetch(`${apiBase}/api/history/${entryId}`, {
        headers: { "X-Workspace-Key": workspaceKey.trim() },
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.detail || "Failed to load entry.");
      onLoadEntry(payload as HistoryEntryDetail);
      setStatusMsg(`Loaded "${payload.title}" (v${payload.version}).`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Load failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(entryId: string) {
    setLoading(true);
    try {
      const res = await fetch(`${apiBase}/api/history/${entryId}`, {
        method: "DELETE",
        headers: { "X-Workspace-Key": workspaceKey.trim() },
      });
      if (!res.ok) throw new Error("Failed to delete entry.");
      setEntries((prev) => prev.filter((item) => item.id !== entryId));
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-teal-700 dark:text-teal-400" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Opt-In Workspace History & Versioning
          </h2>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
              optIn
                ? "bg-teal-50 text-teal-700 ring-1 ring-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:ring-teal-800"
                : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
            }`}
          >
            <Lock className="h-3 w-3" />
            {optIn ? "Opt-In Storage Active" : "Stateless Mode (Default)"}
          </span>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={optIn}
            onChange={(e) => setOptIn(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600 dark:border-slate-600 dark:bg-slate-800"
          />
          Enable brief history
        </label>
      </div>

      {optIn && (
        <div className="mt-4 space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <KeyRound className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-slate-400" />
              <input
                type="password"
                value={workspaceKey}
                onChange={(e) => setWorkspaceKey(e.target.value)}
                placeholder="Workspace passphrase (hashed key, 3+ chars)"
                className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pr-3 pl-8 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <button
              type="button"
              onClick={() => refreshHistory()}
              disabled={loading}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Load Workspace
            </button>
          </div>

          {canSave && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Brief title (e.g., Dental Clinic Redesign)"
                className="flex-1 min-w-[200px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={handleSaveVersion}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                Save Version
              </button>
            </div>
          )}

          {statusMsg && <p className="text-xs text-slate-600 dark:text-slate-400">{statusMsg}</p>}

          {entries.length > 0 && (
            <div className="max-h-48 space-y-2 overflow-y-auto pt-1">
              {entries.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {entry.title}
                    </span>
                    <span className="ml-2 rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800 dark:bg-teal-900/60 dark:text-teal-300">
                      v{entry.version}
                    </span>
                    <span className="ml-2 text-slate-500 dark:text-slate-400">
                      {entry.project_type} • {new Date(entry.updated_at).toLocaleString()}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleLoad(entry.id)}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <Upload className="h-3 w-3" />
                      Load
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(entry.id)}
                      aria-label={`Delete ${entry.title}`}
                      className="rounded border border-rose-200 bg-white p-1 text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:bg-slate-800 dark:text-rose-400 dark:hover:bg-rose-950"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

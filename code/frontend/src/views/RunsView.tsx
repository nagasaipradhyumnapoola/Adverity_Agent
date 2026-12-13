import React, { useEffect, useState } from "react";
import { Download, Play, ShieldCheck, Square } from "lucide-react";
import { api } from "../api";

export const RunsView: React.FC = () => {
  const [runs, setRuns] = useState<Array<Record<string, unknown>>>([]);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [activeRun, setActiveRun] = useState<Record<string, unknown> | null>(null);
  const [usage, setUsage] = useState<Record<string, unknown> | null>(null);

  const refresh = () => {
    api.listRuns().then(setRuns).catch(() => {});
    api.usage().then(setUsage).catch(() => {});
  };

  useEffect(() => {
    refresh();
  }, []);

  useEffect(() => {
    if (!activeRunId) return;
    const es = new EventSource(`/api/runs/${activeRunId}/events`);
    es.onmessage = () => {
      api.getRun(activeRunId).then(setActiveRun).catch(() => {});
      refresh();
    };
    es.onerror = () => {
      es.close();
    };
    const timer = setInterval(() => {
      api.getRun(activeRunId).then((r) => {
        setActiveRun(r);
        if (r.status === "completed" || r.status === "cancelled") {
          clearInterval(timer);
          refresh();
        }
      });
    }, 600);
    return () => {
      es.close();
      clearInterval(timer);
    };
  }, [activeRunId]);

  const startRun = async (split: "sample" | "scored", exportToRoot = false) => {
    const res = await api.createRun({ split, auto_evaluate: true, export_to_root: exportToRoot });
    setActiveRunId(res.run_id);
    refresh();
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-white/[0.1] bg-[#111319] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-editorial text-lg font-bold">Execution Control Centre &amp; Independent Evaluator</h2>
          <p className="text-xs text-zinc-500">
            Execute real batch runs with SSE streaming, independent verification, and CSV export.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => startRun("sample", false)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/[0.1] hover:border-[#E5B36A] text-xs font-medium"
          >
            <Play className="w-3.5 h-3.5 text-[#E5B36A]" /> Run All 37 Samples
          </button>
          <button
            onClick={() => startRun("scored", false)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-zinc-900 text-white dark:bg-[#E5B36A] dark:text-[#090A0D] text-xs font-medium"
          >
            <Play className="w-3.5 h-3.5" /> Run All 500 Scored
          </button>
        </div>
      </div>

      {activeRun && (
        <div className="rounded-xl border border-[#E5B36A]/35 bg-[#111319] p-4 space-y-3">
          <div className="flex items-center justify-between text-xs font-mono">
            <span>
              Run <strong>{String(activeRun.run_id)}</strong> • Status:{" "}
              <strong className="uppercase text-[#E5B36A]">{String(activeRun.status)}</strong>
            </span>
            <span>
              {String(activeRun.completed)} / {String(activeRun.total)} • PASS={String(activeRun.passed)} • FAIL=
              {String(activeRun.failed)}
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-paper-200 dark:bg-obsidian-800 overflow-hidden">
            <div
              className="h-full bg-[#E5B36A] transition-all"
              style={{
                width: `${Math.round(
                  (Number(activeRun.completed || 0) / Math.max(1, Number(activeRun.total || 1))) * 100
                )}%`,
              }}
            />
          </div>
          <div className="flex gap-2">
            {activeRun.status === "running" && (
              <button
                onClick={() => api.cancelRun(String(activeRun.run_id))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-red-500/40 text-red-600 text-xs"
              >
                <Square className="w-3 h-3" /> Cancel
              </button>
            )}
            {activeRun.status === "completed" && (
              <>
                <button
                  onClick={() => api.evaluateRun(String(activeRun.run_id)).then(refresh)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-white/[0.1] text-xs"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#E5B36A]" /> Re-run Evaluator
                </button>
                <a
                  href={`/api/runs/${String(activeRun.run_id)}/export`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-white/[0.1] text-xs"
                >
                  <Download className="w-3.5 h-3.5" /> Export CSV
                </a>
              </>
            )}
          </div>
        </div>
      )}

      {/* Usage Accounting & Run History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-xl border border-white/[0.1] bg-[#111319] p-4">
          <h3 className="font-editorial text-sm font-bold mb-3">Run History ({runs.length})</h3>
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {runs.map((r) => (
              <div
                key={String(r.run_id)}
                onClick={() => {
                  setActiveRunId(String(r.run_id));
                  api.getRun(String(r.run_id)).then(setActiveRun);
                }}
                className="rounded-lg border border-white/[0.06] p-3 text-xs flex items-center justify-between cursor-pointer hover:border-[#E5B36A]"
              >
                <div>
                  <div className="font-mono font-bold">{String(r.run_id)}</div>
                  <div className="font-mono text-[11px] text-zinc-500">
                    split={String(r.split)} • {String(r.completed)}/{String(r.total)} • {String(r.elapsed_s)}s
                  </div>
                </div>
                <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#E5B36A]/15 text-[#F0C98D]">
                  PASS {String(r.passed)}/{String(r.total)}
                </span>
              </div>
            ))}
            {runs.length === 0 && (
              <p className="text-xs text-zinc-500">No UI-launched runs yet. Click a run button above to start.</p>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-white/[0.1] bg-[#111319] p-4 space-y-2">
          <h3 className="font-editorial text-sm font-bold">Measured Inference &amp; Engine Usage</h3>
          <pre className="font-mono text-[11px] bg-[#151821] p-3 rounded border border-white/[0.06] overflow-auto max-h-80">
            {usage ? JSON.stringify(usage, null, 2) : "Loading..."}
          </pre>
        </div>
      </div>
    </div>
  );
};

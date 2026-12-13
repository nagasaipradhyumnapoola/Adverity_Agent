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
    <div className="space-y-6">
      <div className="glass-frosted rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-editorial text-3xl font-semibold text-[#141414]">
            Execution Control Centre &amp; Independent Evaluator
          </h2>
          <p className="text-xs sm:text-sm text-[#5A5650]">
            Execute batch runs with Server-Sent Events progress, independent verification, and CSV export.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => startRun("sample", false)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/80 hover:bg-white text-[#141414] text-xs font-medium transition"
          >
            <Play className="w-3.5 h-3.5 text-[#D97A4A]" /> Run All 37 Samples
          </button>
          <button
            onClick={() => startRun("scored", false)}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#141414] text-[#FAF9F6] hover:bg-[#D97A4A] text-xs font-medium transition"
          >
            <Play className="w-3.5 h-3.5" /> Run All 500 Scored
          </button>
        </div>
      </div>

      {activeRun && (
        <div className="glass-blur-peach rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between text-xs font-mono">
            <span>
              Run <strong>{String(activeRun.run_id)}</strong> · Status:{" "}
              <strong className="uppercase text-[#D97A4A]">{String(activeRun.status)}</strong>
            </span>
            <span>
              {String(activeRun.completed)} / {String(activeRun.total)} · PASS={String(activeRun.passed)} · FAIL=
              {String(activeRun.failed)}
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-white/60 overflow-hidden">
            <div
              className="h-full bg-[#D97A4A] transition-all"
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
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#C94A38]/15 text-[#C94A38] text-xs font-medium"
              >
                <Square className="w-3 h-3" /> Cancel
              </button>
            )}
            {activeRun.status === "completed" && (
              <>
                <button
                  onClick={() => api.evaluateRun(String(activeRun.run_id)).then(refresh)}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-white/80 text-[#141414] text-xs font-medium"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#3D6B5E]" /> Re-run Evaluator
                </button>
                <a
                  href={`/api/runs/${String(activeRun.run_id)}/export`}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#141414] text-[#FAF9F6] text-xs font-medium"
                >
                  <Download className="w-3.5 h-3.5" /> Export CSV
                </a>
              </>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 glass-frosted rounded-3xl p-5">
          <h3 className="font-editorial text-2xl font-semibold mb-3 text-[#141414]">
            Run History ({runs.length})
          </h3>
          <div className="space-y-2.5 max-h-80 overflow-y-auto">
            {runs.map((r) => (
              <div
                key={String(r.run_id)}
                onClick={() => {
                  setActiveRunId(String(r.run_id));
                  api.getRun(String(r.run_id)).then(setActiveRun);
                }}
                className="rounded-2xl bg-white/75 hover:bg-white p-3.5 text-xs flex items-center justify-between cursor-pointer transition"
              >
                <div>
                  <div className="font-mono font-semibold text-[#141414]">{String(r.run_id)}</div>
                  <div className="font-mono text-[11px] text-[#5A5650]">
                    split={String(r.split)} · {String(r.completed)}/{String(r.total)} · {String(r.elapsed_s)}s
                  </div>
                </div>
                <span className="font-mono text-[11px] px-3 py-1 rounded-full bg-[#3D6B5E]/12 text-[#3D6B5E] font-semibold">
                  PASS {String(r.passed)}/{String(r.total)}
                </span>
              </div>
            ))}
            {runs.length === 0 && (
              <p className="text-xs text-[#5A5650]">No UI-launched runs yet. Click a run button above to start.</p>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 glass-frosted rounded-3xl p-5 space-y-3">
          <h3 className="font-editorial text-2xl font-semibold text-[#141414]">
            Measured Inference &amp; Engine Usage
          </h3>
          <pre className="font-mono text-[11px] bg-white/75 p-4 rounded-2xl overflow-auto max-h-80 text-[#141414]">
            {usage ? JSON.stringify(usage, null, 2) : "Loading..."}
          </pre>
        </div>
      </div>
    </div>
  );
};

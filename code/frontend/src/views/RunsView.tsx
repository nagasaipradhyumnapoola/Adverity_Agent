import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  PackageCheck,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Square,
  Upload,
} from "lucide-react";
import { api } from "../api";
import { CaseSummary } from "../types";

interface Props {
  cases: CaseSummary[];
  datasetStatus: Record<string, unknown> | null;
  onDatasetChanged: () => void;
  onOpenCase: (caseId: string) => void;
}

export const RunsView: React.FC<Props> = ({
  cases,
  datasetStatus,
  onDatasetChanged,
  onOpenCase,
}) => {
  const [runs, setRuns] = useState<Array<Record<string, unknown>>>([]);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [activeRun, setActiveRun] = useState<Record<string, unknown> | null>(null);
  const [usage, setUsage] = useState<Record<string, unknown> | null>(null);

  const [selectedSampleId, setSelectedSampleId] = useState<string>("case_01");
  const [selectedScoredId, setSelectedScoredId] = useState<string>("");
  const [exportToRoot, setExportToRoot] = useState<boolean>(false);

  const [uploadStatus, setUploadStatus] = useState<string>("");
  const [customCaseIds, setCustomCaseIds] = useState<string[]>([]);
  const [submittingPkg, setSubmittingPkg] = useState(false);
  const [pkgResult, setPkgResult] = useState<Record<string, unknown> | null>(null);

  const sampleCases = cases.filter((c) => c.split === "sample");
  const scoredCases = cases.filter((c) => c.split === "scored");

  useEffect(() => {
    if (!selectedScoredId && scoredCases.length > 0) {
      setSelectedScoredId(scoredCases[0].case_id);
    }
  }, [scoredCases.length]);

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
    es.onerror = () => es.close();
    const timer = setInterval(() => {
      api.getRun(activeRunId).then((r) => {
        setActiveRun(r);
        if (r.status === "completed" || r.status === "cancelled" || r.status === "failed") {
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

  const startBatch = async (split: "sample" | "scored" | "custom", ids?: string[]) => {
    const res = await api.createRun({
      split,
      case_ids: ids,
      auto_evaluate: true,
      export_to_root: split === "scored" && exportToRoot && !ids,
    });
    setActiveRunId(res.run_id);
    refresh();
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadStatus("Loading CSV...");
    try {
      const text = await file.text();
      const res = await api.uploadRequestsCsv(text);
      setCustomCaseIds(res.case_ids);
      onDatasetChanged();
      setUploadStatus(`Loaded ${res.loaded_count} requests into memory from ${file.name}.`);
    } catch (err) {
      setUploadStatus(`Upload error: ${String(err)}`);
    }
    e.target.value = "";
  };

  const handleReloadDataset = async () => {
    setUploadStatus("Reloading SQLite & CSV dataset...");
    try {
      await api.reloadDataset();
      onDatasetChanged();
      setUploadStatus("Official dataset reloaded cleanly.");
    } catch (err) {
      setUploadStatus(`Reload failed: ${String(err)}`);
    }
  };

  const handleRetryFailed = async (runId: string) => {
    const res = await api.retryFailedRun(runId);
    const retryRun = res.retry_run as Record<string, unknown> | undefined;
    if (retryRun?.run_id) {
      setActiveRunId(String(retryRun.run_id));
      refresh();
    } else {
      setUploadStatus("Zero failed cases to retry in selected run.");
    }
  };

  const handlePreparePackage = async () => {
    setSubmittingPkg(true);
    try {
      const res = await api.prepareSubmission();
      setPkgResult(res);
    } catch (error) {
      setPkgResult(null);
      setUploadStatus(String(error));
    } finally {
      setSubmittingPkg(false);
    }
  };

  const failedRows = ((activeRun?.results_summary as Array<Record<string, unknown>>) || []).filter(
    (r) => r.verdict !== "PASS"
  );

  return (
    <div className="space-y-6">
      <div className="glass-frosted rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-editorial text-3xl font-bold text-[#F5F5F5]">
            Data Loader, Execution Control &amp; Independent Evaluator
          </h1>
          <p className="text-xs sm:text-sm text-[#A3A3A3]">
            Load custom request CSVs, execute single or batch sample/scored runs with live SSE progress, retry
            failures, export CSVs, and verify submission archives.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => startBatch("sample")}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg glass-clear hover:bg-white/10 text-[#F5F5F5] text-xs font-medium transition"
          >
            <Play className="w-3.5 h-3.5 text-[#FFFFFF]" /> Run All {sampleCases.length} Samples
          </button>
          <button
            onClick={() => startBatch("scored")}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#FFFFFF] text-[#0A0A0A] hover:bg-[#E5E5E5] text-xs font-semibold transition"
          >
            <Play className="w-3.5 h-3.5" /> Run All {scoredCases.length} Scored
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 glass-frosted rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-xl font-bold text-[#F5F5F5]">Load &amp; Manage Data</h2>
            <button
              onClick={handleReloadDataset}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg glass-clear hover:bg-white/10 text-xs font-medium text-[#F5F5F5] transition"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#FFFFFF]" /> Reload Dataset
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3 text-xs tabular-nums">
            <div className="rounded-lg bg-white/[0.04] p-3">
              <div className="text-[#A3A3A3]">Samples</div>
              <div className="text-lg font-semibold text-[#F5F5F5]">
                {String(datasetStatus?.sample_cases_count ?? sampleCases.length)}
              </div>
            </div>
            <div className="rounded-lg bg-white/[0.04] p-3">
              <div className="text-[#A3A3A3]">Scored</div>
              <div className="text-lg font-semibold text-[#F5F5F5]">
                {String(datasetStatus?.scored_cases_count ?? scoredCases.length)}
              </div>
            </div>
            <div className="rounded-lg bg-white/[0.04] p-3">
              <div className="text-[#A3A3A3]">Custom Loaded</div>
              <div className="text-lg font-semibold text-[#FFFFFF]">
                {String(datasetStatus?.custom_cases_count ?? customCaseIds.length)}
              </div>
            </div>
          </div>

          <div className="rounded-lg bg-white/[0.04] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-[#F5F5F5]">Import Request CSV</div>
              <div className="text-[11px] text-[#A3A3A3]">
                Upload a CSV following marketing_requests.csv columns
              </div>
            </div>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FFFFFF] text-[#0A0A0A] hover:bg-[#E5E5E5] text-xs font-semibold cursor-pointer transition">
                <Upload className="w-3.5 h-3.5" />
                <span>Choose CSV</span>
                <input type="file" accept=".csv" onChange={handleFileUpload} className="hidden" />
              </label>
              {customCaseIds.length > 0 && (
                <button
                  onClick={() => startBatch("custom", customCaseIds)}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-[#E5E5E5] text-[#0A0A0A] text-xs font-semibold"
                >
                  <Play className="w-3 h-3" /> Run Custom ({customCaseIds.length})
                </button>
              )}
            </div>
          </div>

          {uploadStatus && <div className="text-xs text-[#E5E5E5] font-medium">{uploadStatus}</div>}
        </div>

        <div className="lg:col-span-6 glass-frosted rounded-xl p-5 space-y-4">
          <h2 className="font-editorial text-xl font-bold text-[#F5F5F5]">Targeted Request Runner</h2>

          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <select
                value={selectedSampleId}
                onChange={(e) => setSelectedSampleId(e.target.value)}
                className="flex-1 px-3.5 py-2 rounded-lg bg-[#161616] text-xs text-[#F5F5F5] tabular-nums"
              >
                {sampleCases.map((c) => (
                  <option key={c.case_id} value={c.case_id}>
                    Sample · {c.case_id} ({c.campaign_id}, ${c.budget_usd})
                  </option>
                ))}
              </select>
              <button
                onClick={() => startBatch("custom", [selectedSampleId])}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FFFFFF] text-[#0A0A0A] hover:bg-[#E5E5E5] text-xs font-semibold transition"
              >
                <Play className="w-3 h-3" /> Run Sample
              </button>
              <button
                onClick={() => onOpenCase(selectedSampleId)}
                className="px-3.5 py-2 rounded-lg glass-clear text-xs font-medium text-[#F5F5F5]"
              >
                Open
              </button>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={selectedScoredId}
                onChange={(e) => setSelectedScoredId(e.target.value)}
                className="flex-1 px-3.5 py-2 rounded-lg bg-[#161616] text-xs text-[#F5F5F5] tabular-nums"
              >
                {scoredCases.map((c) => (
                  <option key={c.case_id} value={c.case_id}>
                    Scored · {c.case_id} ({c.campaign_id}, ${c.budget_usd})
                  </option>
                ))}
              </select>
              <button
                onClick={() => selectedScoredId && startBatch("custom", [selectedScoredId])}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FFFFFF] text-[#0A0A0A] hover:bg-[#E5E5E5] text-xs font-semibold transition"
              >
                <Play className="w-3 h-3" /> Run Scored
              </button>
              <button
                onClick={() => selectedScoredId && onOpenCase(selectedScoredId)}
                className="px-3.5 py-2 rounded-lg glass-clear text-xs font-medium text-[#F5F5F5]"
              >
                Open
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.06] text-xs">
            <label className="flex items-center gap-2 text-[#A3A3A3] cursor-pointer">
              <input
                type="checkbox"
                checked={exportToRoot}
                onChange={(e) => setExportToRoot(e.target.checked)}
                className="accent-white"
              />
              Export full 500 run to repository root output.csv
            </label>

            <button
              onClick={handlePreparePackage}
              disabled={submittingPkg}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg glass-clear hover:bg-white/10 text-[#F5F5F5] text-xs font-medium transition"
            >
              <PackageCheck className="w-3.5 h-3.5 text-[#E5E5E5]" />
              {submittingPkg ? "Packaging..." : "Verify & Package code.zip"}
            </button>
          </div>

          {pkgResult && (
            <div className="rounded-lg bg-[#E5E5E5]/15 p-3 text-xs text-[#F5F5F5] tabular-nums flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#E5E5E5] shrink-0" />
              <span>
                Package ready:{" "}
                <strong>{String((pkgResult.code_zip as Record<string, unknown>)?.size_mb)} MB</strong> (
                {String((pkgResult.code_zip as Record<string, unknown>)?.member_count)} files) · output.csv:{" "}
                <strong>{String((pkgResult.output_csv as Record<string, unknown>)?.row_count)} rows</strong>
              </span>
            </div>
          )}
        </div>
      </div>

      {activeRun && (
        <div className="glass-blur-peach rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
            <span>
              Run <strong>{String(activeRun.run_id)}</strong> · Status:{" "}
              <strong className="uppercase text-[#FFFFFF]">{String(activeRun.status)}</strong>
            </span>
            <span>
              {String(activeRun.completed)} / {String(activeRun.total)} · PASS={String(activeRun.passed)} · FAIL=
              {String(activeRun.failed)}
            </span>
          </div>
          <div className="w-full h-2 rounded-lg bg-white/[0.1] overflow-hidden">
            <div
              className="h-full bg-[#FFFFFF] transition-all"
              style={{
                width: `${Math.round(
                  (Number(activeRun.completed || 0) / Math.max(1, Number(activeRun.total || 1))) * 100
                )}%`,
              }}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {activeRun.status === "running" && (
              <button
                onClick={() => api.cancelRun(String(activeRun.run_id))}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-[#737373]/20 text-[#737373] text-xs font-medium"
              >
                <Square className="w-3 h-3" /> Cancel
              </button>
            )}
            {activeRun.status === "completed" && (
              <>
                <button
                  onClick={() => api.evaluateRun(String(activeRun.run_id)).then(refresh)}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg glass-clear text-[#F5F5F5] text-xs font-medium"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#E5E5E5]" /> Re-run Evaluator
                </button>
                <a
                  href={`/api/runs/${String(activeRun.run_id)}/export`}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#FFFFFF] text-[#0A0A0A] text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" /> Export CSV
                </a>
                {Number(activeRun.failed || 0) > 0 && (
                  <button
                    onClick={() => handleRetryFailed(String(activeRun.run_id))}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#737373] text-white text-xs font-medium"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Retry Failed ({String(activeRun.failed)})
                  </button>
                )}
              </>
            )}
          </div>

          {failedRows.length > 0 && (
            <div className="rounded-lg bg-white/[0.05] p-3 space-y-1.5 text-xs">
              <div className="font-semibold text-[#737373]">Failed Cases ({failedRows.length})</div>
              {failedRows.slice(0, 10).map((fr) => (
                <button
                  key={String(fr.case_id)}
                  onClick={() => onOpenCase(String(fr.case_id))}
                  className="block w-full text-left hover:underline text-[#F5F5F5]"
                >
                  {String(fr.case_id)} · {String(fr.campaign_id)} — {String(fr.verdict)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 glass-frosted rounded-xl p-5">
          <h3 className="font-editorial text-xl font-bold mb-3 text-[#F5F5F5]">
            Run History ({runs.length})
          </h3>
          <div className="space-y-2.5 max-h-80 overflow-y-auto tabular-nums">
            {runs.map((r) => (
              <div
                key={String(r.run_id)}
                onClick={() => {
                  setActiveRunId(String(r.run_id));
                  api.getRun(String(r.run_id)).then(setActiveRun);
                }}
                className="rounded-lg bg-white/[0.04] hover:bg-white/[0.08] p-3.5 text-xs flex items-center justify-between cursor-pointer transition"
              >
                <div>
                  <div className="font-semibold text-[#F5F5F5]">{String(r.run_id)}</div>
                  <div className="text-[11px] text-[#A3A3A3]">
                    split={String(r.split)} · {String(r.completed)}/{String(r.total)} · {String(r.elapsed_s)}s
                  </div>
                </div>
                <span className="text-[11px] px-3 py-1 rounded-lg bg-[#E5E5E5]/15 text-[#E5E5E5] font-semibold">
                  PASS {String(r.passed)}/{String(r.total)}
                </span>
              </div>
            ))}
            {runs.length === 0 && (
              <p className="text-xs text-[#A3A3A3]">No runs recorded yet. Launch a run above to start.</p>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 glass-frosted rounded-xl p-5 space-y-3">
          <h3 className="font-editorial text-xl font-bold text-[#F5F5F5]">
            Measured Engine Usage &amp; Cost
          </h3>
          {usage ? (
            <div className="space-y-2.5 text-xs tabular-nums">
              {[
                ["Calls Executed", String(usage.total_calls ?? 0)],
                ["Input Tokens", String(usage.input_tokens ?? 0)],
                ["Output Tokens", String(usage.output_tokens ?? 0)],
                ["Avg Latency", `${String(usage.avg_latency_ms ?? 0)} ms`],
                ["Retries", String(usage.total_retries ?? 0)],
                ["Measured Inference Cost", `$${Number(usage.estimated_total_cost_usd ?? 0).toFixed(2)}`],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between py-1.5 border-b border-white/[0.06]">
                  <span className="text-[#A3A3A3]">{k}</span>
                  <span className="font-semibold text-[#F5F5F5]">{v}</span>
                </div>
              ))}
              <p className="text-[11px] text-[#A3A3A3] pt-1">
                {String(
                  usage.measurement_note ??
                    "Executed via deterministic Python, SciPy MILP/LP, and SQLite/FFmpeg/OCR tools."
                )}
              </p>
            </div>
          ) : (
            <div className="text-xs text-[#A3A3A3]">Loading engine telemetry...</div>
          )}
        </div>
      </div>
    </div>
  );
};

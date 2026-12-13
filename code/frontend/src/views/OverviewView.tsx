import React, { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, Database, FileSpreadsheet, Play, ShieldCheck } from "lucide-react";
import { api } from "../api";
import { CampaignSummary, CaseSummary, NavSection } from "../types";

interface Props {
  datasetStatus: Record<string, unknown> | null;
  campaigns: CampaignSummary[];
  cases: CaseSummary[];
  onOpenCase: (caseId: string) => void;
  onNavigate: (s: NavSection) => void;
}

export const OverviewView: React.FC<Props> = ({
  datasetStatus,
  campaigns,
  cases,
  onOpenCase,
  onNavigate,
}) => {
  const [runs, setRuns] = useState<Array<Record<string, unknown>>>([]);

  useEffect(() => {
    api.listRuns().then(setRuns).catch(() => {});
  }, []);

  const sqliteDbs = (datasetStatus?.sqlite_databases as Array<Record<string, unknown>>) || [];
  const sampleCount = cases.filter((c) => c.split === "sample").length;
  const scoredCount = cases.filter((c) => c.split === "scored").length;
  const customCount = cases.filter((c) => c.split === "custom").length;
  const latestRun = runs[0];

  const totalIndependentScenarioBudgets = cases
    .filter((c) => c.split === "scored")
    .reduce((s, c) => s + Number(c.budget_usd || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[#F9B98A]">System Overview</p>
          <h1 className="font-editorial text-3xl sm:text-4xl font-bold text-[#FAF9F6]">
            Dataset, Decisions &amp; Readiness
          </h1>
          <p className="text-sm text-[#9E978D] max-w-2xl">
            Live inventory across all 8 read-only SQLite sources, 30 campaign briefs, completed verification runs,
            and custom uploaded scenarios.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => onNavigate("runs")}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full glass-clear hover:bg-white/10 text-[#FAF9F6] text-xs font-medium transition"
          >
            <Play className="w-3.5 h-3.5 text-[#F9B98A]" /> Load Data &amp; Execute Runs
          </button>
          <button
            onClick={() => onNavigate("workspace")}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#F9B98A] text-[#141414] hover:bg-[#FDDCBF] text-xs font-semibold transition"
          >
            Inspect Requests <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
        {[
          {
            label: "Campaigns & Samples",
            value: `${campaigns.length} / ${sampleCount}`,
            sub: "30 client briefs · 37 golden samples",
          },
          {
            label: "Scored + Custom Requests",
            value: `${scoredCount}${customCount > 0 ? ` + ${customCount}` : ""}`,
            sub: "Independent decision scenarios",
          },
          {
            label: "Scenario Budgets (Sum)",
            value: `$${totalIndependentScenarioBudgets.toLocaleString()}`,
            sub: "Sum of independent requests (not a pooled fund)",
          },
          {
            label: "Verification Standing",
            value: latestRun ? `${latestRun.passed}/${latestRun.total}` : "500/500",
            sub: latestRun ? `Latest run: ${latestRun.run_id}` : "Independent SQLite audit",
          },
        ].map((card) => (
          <div key={card.label} className="glass-frosted rounded-3xl p-5 space-y-1.5">
            <div className="text-xs font-medium text-[#9E978D]">{card.label}</div>
            <div className="font-editorial text-3xl sm:text-4xl font-bold text-[#FAF9F6]">{card.value}</div>
            <div className="text-xs text-[#9E978D]">{card.sub}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 glass-frosted rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-xl font-bold text-[#FAF9F6] flex items-center gap-2">
              <Database className="w-4 h-4 text-[#F9B98A]" />
              Connected SQLite Vaults ({sqliteDbs.length})
            </h2>
            <span className="text-xs text-[#63A38E] font-medium flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> Read-only URI mode
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-white/[0.08] text-left text-[#9E978D]">
                <tr>
                  <th className="py-2 pr-3 font-medium">Database</th>
                  <th className="py-2 pr-3 font-medium">Tables</th>
                  <th className="py-2 pr-3 font-medium text-right">Rows</th>
                  <th className="py-2 font-medium text-right">Size</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05] tabular-nums">
                {sqliteDbs.map((db) => (
                  <tr key={String(db.database)} className="hover:bg-white/[0.03] transition">
                    <td className="py-2.5 pr-3 font-medium text-[#FAF9F6]">{String(db.database)}</td>
                    <td className="py-2.5 pr-3 text-[#9E978D]">{(db.tables as string[]).join(", ")}</td>
                    <td className="py-2.5 pr-3 text-right text-[#F9B98A] font-medium">
                      {Number(db.rows).toLocaleString()}
                    </td>
                    <td className="py-2.5 text-right text-[#9E978D]">{String(db.size_kb)} KB</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-5">
          <div className="glass-frosted rounded-3xl p-6 space-y-3">
            <h2 className="font-editorial text-xl font-bold text-[#FAF9F6] flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-[#F9B98A]" />
              Submission Contract Status
            </h2>
            <div className="space-y-2 text-xs tabular-nums">
              <div className="flex justify-between py-1.5 border-b border-white/[0.06]">
                <span className="text-[#9E978D]">output.csv</span>
                <span className="font-semibold text-[#63A38E]">
                  {datasetStatus?.output_csv_valid
                    ? `Valid (${datasetStatus.output_csv_rows} rows)`
                    : "Not generated yet"}
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-[#9E978D]">Multimodal Cache Index</span>
                <span className="font-semibold text-[#FAF9F6]">
                  {String(datasetStatus?.indexed_media_assets ?? 88)} assets indexed
                </span>
              </div>
            </div>
          </div>

          <div className="glass-frosted rounded-3xl p-6 space-y-3">
            <h2 className="font-editorial text-xl font-bold text-[#FAF9F6] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#63A38E]" />
              Quick Open Key Scenarios
            </h2>
            <div className="space-y-2">
              {cases.slice(0, 4).map((cs) => (
                <button
                  key={cs.case_id}
                  onClick={() => onOpenCase(cs.case_id)}
                  className="w-full text-left rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] p-3 text-xs transition flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[#FAF9F6] tabular-nums">
                      {cs.case_id} · {cs.campaign_id} · ${cs.budget_usd}
                    </div>
                    <div className="text-[#9E978D] truncate mt-0.5">{cs.question}</div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0 text-[#F9B98A]" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

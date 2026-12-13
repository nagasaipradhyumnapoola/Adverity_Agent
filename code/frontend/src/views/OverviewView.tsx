import React, { useState } from "react";
import { ArrowUpRight, CheckCircle2, Coins, Database, FileCheck2, ShieldCheck } from "lucide-react";
import { ArchitectureFlowchart } from "../components/ArchitectureFlowchart";
import { LayeredCaseDeck } from "../components/LayeredCaseDeck";
import { CampaignSummary, CaseSummary, DecisionPlan } from "../types";

interface Props {
  datasetStatus: Record<string, unknown> | null;
  campaigns: CampaignSummary[];
  cases: CaseSummary[];
  activePlan: DecisionPlan | null;
  onSelectCase: (caseId: string) => void;
  onNavigate: (section: "workspace" | "budget" | "creative" | "runs") => void;
}

export const OverviewView: React.FC<Props> = ({
  datasetStatus,
  campaigns,
  cases,
  activePlan,
  onSelectCase,
  onNavigate,
}) => {
  const [pillTab, setPillTab] = useState<"flow" | "deck" | "matrix">("flow");

  return (
    <div className="space-y-6">
      {/* Editorial Hero Header with Pill Switcher (References #1, #2, #3) */}
      <div className="rounded-2xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-950 p-6 paper-grain">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 font-condensed uppercase tracking-[0.2em] text-xs text-emerald-700 dark:text-emerald-400">
              <span>HackerRank Orchestrate • December 2026</span>
            </div>
            <h1 className="font-editorial text-2xl sm:text-3xl font-bold tracking-tight leading-snug">
              Where should the client’s{" "}
              <span className="font-display italic font-semibold text-emerald-700 dark:text-emerald-400">
                next dollar
              </span>{" "}
              go?
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Autonomous root-cause marketing intelligence across{" "}
              <strong className="text-zinc-900 dark:text-zinc-100">30 client campaigns</strong>, enforcing{" "}
              <code className="font-mono text-xs px-1 py-0.5 rounded bg-paper-200 dark:bg-obsidian-800">as_of</code>{" "}
              temporal cutoffs, creative clearances, secondary guardrails, and mathematical MILP/LP allocation.
            </p>
          </div>

          {/* Floating Pill Switcher inspired by Reference #3 */}
          <div className="inline-flex items-center p-1 rounded-full bg-paper-200 dark:bg-obsidian-800 border border-paper-300 dark:border-obsidian-700 self-start">
            {(
              [
                { id: "flow", label: "architecture" },
                { id: "deck", label: "case deck" },
                { id: "matrix", label: "campaigns" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                onClick={() => setPillTab(t.id)}
                className={`px-4 py-1.5 rounded-full text-xs font-medium transition ${
                  pillTab === t.id
                    ? "bg-white dark:bg-obsidian-950 text-zinc-900 dark:text-white shadow-sm"
                    : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* KPI Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-6">
          <div className="rounded-xl border border-paper-300 dark:border-obsidian-700 bg-paper-50 dark:bg-obsidian-900 p-4">
            <div className="flex items-center justify-between text-xs text-zinc-500 mb-1">
              <span className="font-condensed uppercase tracking-wider">Campaigns</span>
              <Database className="w-3.5 h-3.5 text-emerald-600" />
            </div>
            <div className="font-cooper text-2xl font-bold">
              {String(datasetStatus?.campaigns_count ?? campaigns.length)}
            </div>
            <div className="font-mono text-[11px] text-zinc-500 mt-0.5">
              {String(datasetStatus?.indexed_media_assets ?? 88)} indexed assets
            </div>
          </div>

          <div className="rounded-xl border border-paper-300 dark:border-obsidian-700 bg-paper-50 dark:bg-obsidian-900 p-4">
            <div className="flex items-center justify-between text-xs text-zinc-500 mb-1">
              <span className="font-condensed uppercase tracking-wider">Decision Requests</span>
              <FileCheck2 className="w-3.5 h-3.5 text-blue-600" />
            </div>
            <div className="font-cooper text-2xl font-bold">
              {String(datasetStatus?.scored_cases_count ?? 500)}{" "}
              <span className="text-sm font-sans font-normal text-zinc-500">
                + {String(datasetStatus?.sample_cases_count ?? 37)} samples
              </span>
            </div>
            <div className="font-mono text-[11px] text-zinc-500 mt-0.5">
              CSV: {datasetStatus?.output_csv_valid ? "500 rows VALID" : "Pending run"}
            </div>
          </div>

          <div className="rounded-xl border border-paper-300 dark:border-obsidian-700 bg-paper-50 dark:bg-obsidian-900 p-4">
            <div className="flex items-center justify-between text-xs text-zinc-500 mb-1">
              <span className="font-condensed uppercase tracking-wider">Active Case Split</span>
              <Coins className="w-3.5 h-3.5 text-amber-600" />
            </div>
            <div className="font-cooper text-2xl font-bold">
              $
              {activePlan
                ? activePlan.allocations.reduce((s, a) => s + a.allocation_usd, 0).toFixed(0)
                : "0"}
              <span className="text-sm font-sans font-normal text-zinc-500">
                {" "}
                / ${activePlan?.budget_usd ?? 0}
              </span>
            </div>
            <div className="font-mono text-[11px] text-zinc-500 mt-0.5">
              {activePlan?.case_id ?? "—"} • unalloc ${activePlan?.unallocated_budget_usd ?? 0}
            </div>
          </div>

          <div className="rounded-xl border border-paper-300 dark:border-obsidian-700 bg-paper-50 dark:bg-obsidian-900 p-4">
            <div className="flex items-center justify-between text-xs text-zinc-500 mb-1">
              <span className="font-condensed uppercase tracking-wider">Verifier Verdict</span>
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            </div>
            <div className="font-cooper text-2xl font-bold flex items-center gap-2">
              {activePlan?.verification_verdict ?? "PASS"}
              <CheckCircle2 className="w-5 h-5 text-emerald-500" />
            </div>
            <div className="font-mono text-[11px] text-zinc-500 mt-0.5">
              {activePlan
                ? `${activePlan.verification_checks.filter((c) => c.passed).length}/${activePlan.verification_checks.length} checks`
                : "Independent auditor"}
            </div>
          </div>
        </div>
      </div>

      {/* Main Switchable Centerpiece */}
      {pillTab === "flow" && (
        <ArchitectureFlowchart
          trace={activePlan?.trace}
          caseId={activePlan?.case_id}
          verdict={activePlan?.verification_verdict}
        />
      )}

      {pillTab === "deck" && (
        <LayeredCaseDeck
          onSelectCase={(cid) => {
            onSelectCase(cid);
            onNavigate("workspace");
          }}
        />
      )}

      {pillTab === "matrix" && (
        <div className="rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-editorial text-base font-bold">30 Client Campaigns</h3>
            <button
              onClick={() => onNavigate("runs")}
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              Open Runs &amp; Evaluation <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {campaigns.map((c) => {
              const firstCase = cases.find((x) => x.campaign_id === c.campaign_id);
              return (
                <button
                  key={c.campaign_id}
                  onClick={() => {
                    if (firstCase) {
                      onSelectCase(firstCase.case_id);
                      onNavigate("workspace");
                    }
                  }}
                  className="text-left rounded-lg border border-paper-300 dark:border-obsidian-700 p-3 hover:border-emerald-500/60 transition bg-paper-50/50 dark:bg-obsidian-850"
                >
                  <div className="flex items-center justify-between text-[11px] font-mono text-zinc-500 mb-1">
                    <span>{c.campaign_id}</span>
                    <span>
                      {c.scored_cases} scored / {c.sample_cases} sample
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                    {c.title}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Quick Action Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          onClick={() => onNavigate("workspace")}
          className="text-left rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 p-4 hover:border-emerald-500 transition"
        >
          <div className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400 mb-1">01 • WORKSPACE</div>
          <div className="font-editorial text-sm font-bold mb-1">3-Panel Agent Investigation</div>
          <p className="text-xs text-zinc-500">Ask natural-language questions, inspect tool traces and root-cause funnel drops.</p>
        </button>
        <button
          onClick={() => onNavigate("budget")}
          className="text-left rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 p-4 hover:border-emerald-500 transition"
        >
          <div className="font-mono text-[11px] text-blue-600 dark:text-blue-400 mb-1">02 • OPTIMIZER</div>
          <div className="font-editorial text-sm font-bold mb-1">Budget &amp; What-If Simulator</div>
          <p className="text-xs text-zinc-500">Re-run SciPy MILP/LP allocations under modified budgets, guardrails, and exclusions.</p>
        </button>
        <button
          onClick={() => onNavigate("creative")}
          className="text-left rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 p-4 hover:border-emerald-500 transition"
        >
          <div className="font-mono text-[11px] text-amber-600 dark:text-amber-400 mb-1">03 • MULTIMODAL</div>
          <div className="font-editorial text-sm font-bold mb-1">Creative Studio &amp; OCR</div>
          <p className="text-xs text-zinc-500">Inspect real video frames, seek to segment timestamps, and audit placement clearances.</p>
        </button>
      </div>
    </div>
  );
};

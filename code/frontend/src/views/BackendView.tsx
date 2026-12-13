import React from "react";
import { ArchitectureFlowchart } from "../components/ArchitectureFlowchart";
import { DecisionPlan } from "../types";

interface Props {
  activePlan: DecisionPlan | null;
}

const BACKEND_LAYERS = [
  {
    step: "01",
    module: "code/backend/agent/intent.py",
    title: "Business Intent Compiler",
    summary:
      "Parses each CSV request + campaign brief into a typed BusinessIntent contract: objective (cost_per_outcome, max_confirmed_outcomes, net_value), secondary operator/limit, discrete block flags, dated shared spend caps, per-ad contribution terms, and A/B test deadlines.",
    outputs: "BusinessIntent, SharedCapRule[], extracted_clauses",
  },
  {
    step: "02",
    module: "code/backend/evidence/engine.py",
    title: "Temporal Evidence Engine (Read-Only SQLite)",
    summary:
      "Connects via mode=ro to all 8 SQLite databases (case_scopes, ad_limits, ads, delivery_report, outcome_reports, secondary_reports, ab_tests, video_segment_metrics). Enforces delivery_date <= as_of, latest snapshot reported_on <= as_of, and effective_on <= as_of while filtering out unapproved next-cycle revisions.",
    outputs: "ScopeRecord[], DeliveryRecord[], OutcomeSnapshot, SecondarySnapshot, AdLimitRecord",
  },
  {
    step: "03",
    module: "code/backend/intelligence/funnel.py & finance.py",
    title: "Funnel Root-Cause & Financial Math",
    summary:
      "Reconstructs Impressions -> Clicks -> Mid-Funnel -> Qualifying Outcomes, aggregates raw numerator/denominator counts before calculating combined rates, computes signed net contribution, cohort headroom (pp), and +1 adverse-event stress tests.",
    outputs: "FunnelDiagnosis[], CPO, net_value, headroom & stress metrics",
  },
  {
    step: "04",
    module: "code/backend/intelligence/creative.py & media_inspector.py",
    title: "Multimodal Creative & Clearance Engine",
    summary:
      "Uses a SHA-256 content-addressed media index built via Pillow (dimensions, brightness, dark/light/RGB ratios, top-76% crop), FFmpeg (frame extraction over exact played video_segment_metrics windows), and Windows WinRT OCR to verify placement sign-offs and generate timestamped creative recommendations.",
    outputs: "creative_cleared, creative_recommendations_json",
  },
  {
    step: "05",
    module: "code/backend/intelligence/experiments.py",
    title: "Experiment Science & Feasibility",
    summary:
      "Reconstructs completed A/B comparisons, pools multi-delivery arms only when assignment_method confirms disjoint keys (excluding contaminated refill deliveries), flags confounded multi-variable tests, and verifies proposed test budgets and delivery+review result dates.",
    outputs: "comparisons_json (analyzed & proposed)",
  },
  {
    step: "06",
    module: "code/backend/optimization/solver.py",
    title: "Constraint-Aware Capital Optimizer",
    summary:
      "Solves continuous LP allocations via scipy.optimize.milp (budget, scope caps, per-ad stock caps, residual scope capacity, and shared caps) and exact subset optimization for indivisible full-budget / block alternatives. Leaves unsupported dollars unallocated.",
    outputs: "allocations_json, unallocated_budget_usd",
  },
  {
    step: "07",
    module: "code/backend/verification/evaluator.py & exporters/csv_exporter.py",
    title: "Independent Verifier, Repair Loop & Contract Exporter",
    summary:
      "Re-queries raw SQLite records independently across 6 critical checks (budget reconciliation, scope/ad/shared caps, creative clearance, temporal provenance <= as_of, metric recalculation, test feasibility) with <= 2 targeted repair iterations, then serializes compact UTF-8 LF output.csv.",
    outputs: "PASS/FAIL verdict, evaluation.md, usage_report.md, output.csv",
  },
];

const API_ENDPOINTS = [
  ["GET", "/api/health", "Service health & version"],
  ["GET", "/api/dataset/status", "Campaign, request, media & output.csv validation state"],
  ["GET", "/api/campaigns & /{id}", "30 campaign briefs, ad catalogs, and linked cases"],
  ["GET", "/api/cases & /{id}", "537 requests (500 scored + 37 samples) with scopes"],
  ["POST", "/api/cases/{id}/solve", "Run full AgentOrchestrator (supports exploratory as_of/budget)"],
  ["POST", "/api/agent/query", "Natural-language Q&A invoking real backend tools"],
  ["POST", "/api/optimize", "Interactive MILP/LP What-If scenario re-optimization"],
  ["POST", "/api/creatives/analyze", "Inspect ad media, OCR text, and video segment engagement"],
  ["POST", "/api/experiments/design", "Calculate A/B test cost, budget fit & deadline feasibility"],
  ["GET", "/api/evidence/{source_id}", "Retrieve exact raw SQLite/CSV record by source ID"],
  ["POST/GET", "/api/runs, /events, /evaluate, /export", "Batch runs with SSE streaming, evaluation & CSV export"],
];

export const BackendView: React.FC<Props> = ({ activePlan }) => {
  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <div className="font-mono text-xs uppercase tracking-widest text-emerald-700 dark:text-emerald-400">
          End-to-End System Architecture
        </div>
        <h1 className="font-editorial text-2xl sm:text-3xl font-bold">
          How Adverity Agent Works Under the Hood
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-3xl">
          The website, FastAPI endpoints, and CLI batch runner (<code className="font-mono text-xs">python code/main.py</code>)
          all invoke the exact same deterministic <code className="font-mono text-xs">AgentOrchestrator</code> pipeline.
        </p>
      </div>

      {/* Live Execution Graph */}
      <ArchitectureFlowchart
        trace={activePlan?.trace}
        caseId={activePlan?.case_id}
        verdict={activePlan?.verification_verdict}
      />

      {/* Organized 7-Stage Backend Pipeline Breakdown */}
      <div className="space-y-4">
        <h2 className="font-editorial text-lg font-bold">Organized Backend Module Pipeline</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {BACKEND_LAYERS.map((layer) => (
            <div
              key={layer.step}
              className="rounded-xl border border-paper-300 dark:border-obsidian-800 bg-white dark:bg-obsidian-900 p-5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  STAGE {layer.step}
                </span>
                <span className="font-mono text-[11px] text-zinc-500 truncate">{layer.module}</span>
              </div>
              <h3 className="font-editorial text-base font-bold">{layer.title}</h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">{layer.summary}</p>
              <div className="pt-2 border-t border-paper-200 dark:border-obsidian-800 font-mono text-[10.5px] text-zinc-500">
                Outputs: <span className="text-zinc-800 dark:text-zinc-200">{layer.outputs}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Data Model & API Contracts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 rounded-xl border border-paper-300 dark:border-obsidian-800 bg-white dark:bg-obsidian-900 p-5 space-y-3">
          <h3 className="font-editorial text-base font-bold">SQLite Join Key Topology</h3>
          <pre className="font-mono text-[11px] leading-relaxed bg-paper-50 dark:bg-obsidian-950 p-4 rounded-lg border border-paper-200 dark:border-obsidian-800 overflow-x-auto text-zinc-700 dark:text-zinc-300">
{`marketing_requests.csv (case_id, campaign_id, as_of)
  ├── campaign_briefs/*.md        [campaign_id]
  └── case_scopes.sqlite          [case_id -> scope_id]
        ├── ad_limits.sqlite      [scope_id + ad_id, eff <= as_of]
        └── delivery_report       [scope_id -> delivery_id]
              ├── ads.sqlite      [ad_id -> copy, cta, media]
              ├── outcome_reports [delivery_id, rep <= as_of]
              ├── secondary_reps  [delivery_id, rep <= as_of]
              ├── ab_tests        [delivery_id -> comparison_id]
              └── video_segments  [delivery_id -> ms window]`}
          </pre>
        </div>

        <div className="lg:col-span-7 rounded-xl border border-paper-300 dark:border-obsidian-800 bg-white dark:bg-obsidian-900 p-5 space-y-3">
          <h3 className="font-editorial text-base font-bold">FastAPI Endpoint Surface</h3>
          <div className="divide-y divide-paper-200 dark:divide-obsidian-800 text-xs">
            {API_ENDPOINTS.map(([method, path, desc]) => (
              <div key={path} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-paper-200 dark:bg-obsidian-800 font-semibold">
                    {method}
                  </span>
                  <span className="font-mono text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                    {path}
                  </span>
                </div>
                <span className="text-zinc-500 text-[11.5px]">{desc}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

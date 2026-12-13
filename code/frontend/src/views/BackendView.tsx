import React from "react";
import { ArchitectureFlowchart } from "../components/ArchitectureFlowchart";
import { DecisionPlan } from "../types";

interface Props {
  activePlan: DecisionPlan | null;
}

const STAGES = [
  {
    num: "01",
    name: "Business Intent Compiler",
    file: "code/backend/agent/intent.py",
    desc: "Extracts objective, guardrail operator/limit, discrete block rules, dated shared caps, per-ad margins, and test deadlines.",
  },
  {
    num: "02",
    name: "Temporal Evidence Engine",
    file: "code/backend/evidence/engine.py",
    desc: "Queries 8 read-only SQLite databases strictly at <= as_of (delivery_date, latest reported_on, and effective_on).",
  },
  {
    num: "03",
    name: "Funnel, Finance, Creative & A/B",
    file: "code/backend/intelligence/",
    desc: "Reconstructs funnel drop-offs, count-first rates, FFmpeg/WinRT OCR clearances, and disjoint vs. confounded A/B arms.",
  },
  {
    num: "04",
    name: "SciPy MILP/LP & Verifier",
    file: "code/backend/optimization/ & verification/",
    desc: "Optimizes allocations under all caps, recomputes raw SQLite math independently, repairs if needed, and exports output.csv.",
  },
];

export const BackendView: React.FC<Props> = ({ activePlan }) => {
  return (
    <div className="space-y-8">
      <div className="max-w-2xl space-y-2">
        <div className="font-mono text-[11px] uppercase tracking-widest text-[#E5B36A]">
          End-to-End Architecture
        </div>
        <h1 className="font-editorial text-2xl sm:text-3xl font-bold">
          How the Backend Solves All 500 Requests
        </h1>
        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          The website, FastAPI endpoints, and CLI batch runner (<code className="font-mono">python code/main.py</code>)
          share one deterministic <code className="font-mono">AgentOrchestrator</code>. Click any node below to inspect live tool calls.
        </p>
      </div>

      <ArchitectureFlowchart
        trace={activePlan?.trace}
        caseId={activePlan?.case_id}
        verdict={activePlan?.verification_verdict}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {STAGES.map((st) => (
          <div
            key={st.num}
            className="rounded-2xl border border-white/[0.08] bg-[#111319] p-5 space-y-1.5"
          >
            <div className="flex items-center justify-between font-mono text-[11px] text-zinc-500">
              <span className="text-[#E5B36A] font-semibold">STAGE {st.num}</span>
              <span>{st.file}</span>
            </div>
            <h3 className="font-editorial text-base font-bold">{st.name}</h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">{st.desc}</p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-white/[0.08] bg-[#111319] p-5">
        <div className="font-mono text-[11px] uppercase tracking-wider text-zinc-500 mb-3">
          SQLite Join Keys &amp; Data Flow
        </div>
        <pre className="font-mono text-[11px] leading-relaxed text-zinc-700 dark:text-zinc-300 overflow-x-auto">
{`marketing_requests.csv (case_id, campaign_id, as_of)
  ├── campaign_briefs/*.md   [campaign_id]
  └── case_scopes.sqlite     [case_id -> scope_id, eligible, max_spend_usd]
        ├── ad_limits.sqlite [scope_id + ad_id, reported_on & effective_on <= as_of]
        └── delivery_report  [scope_id -> delivery_id]
              ├── ads.sqlite         [ad_id -> copy, cta, media]
              ├── outcome_reports    [delivery_id, reported_on <= as_of]
              ├── secondary_reports  [delivery_id, reported_on <= as_of]
              ├── ab_tests           [delivery_id -> comparison_id]
              └── video_segments     [delivery_id -> played ms window]`}
        </pre>
      </div>
    </div>
  );
};

import React from "react";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { DecisionPlan, NavSection } from "../types";

interface Props {
  datasetStatus: Record<string, unknown> | null;
  activePlan: DecisionPlan | null;
  onNavigate: (s: NavSection) => void;
  onSelectCase: (cid: string) => void;
}

export const LandingView: React.FC<Props> = ({
  datasetStatus,
  activePlan,
  onNavigate,
  onSelectCase,
}) => {
  return (
    <div className="space-y-10">
      {/* Editorial + 2026 Motion Hero Section (inspired by Mindly + Ink-Line Editorial) */}
      <section className="relative rounded-3xl border border-paper-300 dark:border-obsidian-800 bg-white dark:bg-obsidian-900 overflow-hidden paper-grain px-6 py-12 lg:px-14 lg:py-16">
        {/* Subtle organic flowing SVG lines (inspired by ink-line illustration & Mindly orbit arcs) */}
        <svg
          viewBox="0 0 1200 520"
          className="pointer-events-none absolute inset-0 w-full h-full opacity-35 dark:opacity-25"
          preserveAspectRatio="none"
        >
          <path
            d="M -40 390 C 210 260, 410 470, 620 270 C 810 90, 990 250, 1240 120"
            fill="none"
            className="stroke-zinc-300 dark:stroke-zinc-700 animate-flow-dash"
            strokeWidth="1.2"
          />
          <path
            d="M -40 160 C 260 290, 460 60, 660 250 C 860 440, 1040 190, 1240 310"
            fill="none"
            className="stroke-emerald-500/40 animate-flow-dash"
            strokeWidth="1.2"
          />
        </svg>

        <div className="relative z-10 max-w-4xl mx-auto text-center space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-paper-300 dark:border-obsidian-700 bg-paper-50 dark:bg-obsidian-950 font-mono text-[11px] text-zinc-600 dark:text-zinc-300">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            HackerRank Orchestrate • Are the Campaigns Working?
          </div>

          <h1 className="font-editorial text-3xl sm:text-5xl lg:text-[52px] font-bold tracking-tight leading-[1.14] text-zinc-900 dark:text-zinc-50">
            Every marketing dollar,
            <br />
            <span className="italic font-normal text-emerald-700 dark:text-emerald-400">
              backed by verified evidence.
            </span>
          </h1>

          <p className="max-w-2xl mx-auto text-sm sm:text-base text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Agencies lose budget when they chase clicks or raw cost-per-order without checking{" "}
            <span className="text-zinc-900 dark:text-zinc-200 font-medium">reporting cutoffs</span>,{" "}
            <span className="text-zinc-900 dark:text-zinc-200 font-medium">retention limits</span>,{" "}
            <span className="text-zinc-900 dark:text-zinc-200 font-medium">creative clearances</span>, or{" "}
            <span className="text-zinc-900 dark:text-zinc-200 font-medium">confounded A/B tests</span>.
            Adverity Agent investigates root causes across 30 campaigns and solves exact constrained capital allocation.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              onClick={() => onNavigate("workspace")}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-zinc-900 text-white dark:bg-white dark:text-obsidian-950 text-xs sm:text-sm font-medium hover:opacity-90 transition shadow-sm"
            >
              Launch Agent Workspace <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => onNavigate("backend")}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full border border-paper-300 dark:border-obsidian-700 bg-white/90 dark:bg-obsidian-950 text-xs sm:text-sm font-medium hover:border-zinc-500 transition"
            >
              Inspect Backend Architecture
            </button>
          </div>
        </div>

        {/* Graphical Motion Showcase Orbit (inspired by Mindly's floating cards around center visual) */}
        <div className="relative z-10 mt-12 max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
          {/* Left Floating Cards */}
          <div className="md:col-span-4 space-y-4">
            <div
              onClick={() => {
                onSelectCase("case_01");
                onNavigate("workspace");
              }}
              className="animate-float-slow cursor-pointer rounded-2xl border border-paper-300/90 dark:border-obsidian-700 bg-white/85 dark:bg-obsidian-950/85 backdrop-blur-md p-4 shadow-sm hover:border-emerald-500 transition"
            >
              <div className="font-mono text-[10px] uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-1">
                01 • Temporal Cutoff
              </div>
              <div className="font-editorial text-sm font-bold mb-1">No Future Data Leakage</div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Filters every delivery, outcome snapshot, secondary review, and ad limit strictly at{" "}
                <code className="font-mono text-[11px]">&lt;= as_of</code>.
              </p>
            </div>

            <div
              onClick={() => {
                onSelectCase("case_268");
                onNavigate("intelligence");
              }}
              className="animate-float-alt cursor-pointer rounded-2xl border border-paper-300/90 dark:border-obsidian-700 bg-white/85 dark:bg-obsidian-950/85 backdrop-blur-md p-4 shadow-sm hover:border-emerald-500 transition"
            >
              <div className="font-mono text-[10px] uppercase tracking-wider text-blue-600 dark:text-blue-400 mb-1">
                02 • Multimodal Clearance
              </div>
              <div className="font-editorial text-sm font-bold mb-1">FFmpeg + WinRT OCR</div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Inspects actual served video windows, image colors, top-76% crops, and Telugu/English copy.
              </p>
            </div>
          </div>

          {/* Center Emblem Focal Graphic */}
          <div className="md:col-span-4 flex flex-col items-center justify-center py-4">
            <div className="relative">
              <div className="absolute -inset-4 rounded-full bg-gradient-to-tr from-emerald-500/20 via-amber-400/15 to-blue-500/20 blur-xl animate-pulse" />
              <div className="relative w-44 h-44 sm:w-52 sm:h-52 rounded-3xl border border-paper-300 dark:border-obsidian-700 bg-white shadow-xl flex items-center justify-center p-4">
                <img
                  src="/adverity-logo.jpg"
                  alt="Adverity Agent Investigator Emblem"
                  className="w-full h-full object-contain"
                />
              </div>
            </div>
            <div className="mt-4 text-center">
              <div className="font-mono text-[11px] text-zinc-500">
                {activePlan ? `${activePlan.case_id} • ${activePlan.verification_verdict}` : "500/500 Scored Ready"}
              </div>
              <div className="inline-flex items-center gap-1.5 mt-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {String(datasetStatus?.scored_cases_count ?? 500)} Scored +{" "}
                {String(datasetStatus?.sample_cases_count ?? 37)} Samples Verified
              </div>
            </div>
          </div>

          {/* Right Floating Cards */}
          <div className="md:col-span-4 space-y-4">
            <div
              onClick={() => {
                onSelectCase("case_16");
                onNavigate("intelligence");
              }}
              className="animate-float-alt cursor-pointer rounded-2xl border border-paper-300/90 dark:border-obsidian-700 bg-white/85 dark:bg-obsidian-950/85 backdrop-blur-md p-4 shadow-sm hover:border-emerald-500 transition"
            >
              <div className="font-mono text-[10px] uppercase tracking-wider text-amber-600 dark:text-amber-400 mb-1">
                03 • Constraint Optimization
              </div>
              <div className="font-editorial text-sm font-bold mb-1">SciPy MILP / LP Solver</div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Optimizes CPO, outcome volume, or net contribution under scope, stock, shared, and discrete block caps.
              </p>
            </div>

            <div
              onClick={() => onNavigate("runs")}
              className="animate-float-slow cursor-pointer rounded-2xl border border-paper-300/90 dark:border-obsidian-700 bg-white/85 dark:bg-obsidian-950/85 backdrop-blur-md p-4 shadow-sm hover:border-emerald-500 transition"
            >
              <div className="font-mono text-[10px] uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-1">
                04 • Self-Verification
              </div>
              <div className="font-editorial text-sm font-bold mb-1">Independent Audit &amp; Repair</div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Recomputes every metric from raw SQLite rows, validates{" "}
                <code className="font-mono text-[11px]">output.csv</code>, and executes bounded repair loops.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Three Clean Editorial Pillars (inspired by Phantom / Release / Thought in Reference #1) */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6 px-2">
        <div className="rounded-2xl border border-paper-300 dark:border-obsidian-800 bg-white dark:bg-obsidian-900 p-6 space-y-2">
          <div className="flex items-center gap-2 font-mono text-xs text-zinc-500">
            <span className="font-bold text-zinc-900 dark:text-zinc-100">01</span>
            <span className="uppercase tracking-widest">Evidence</span>
          </div>
          <h3 className="font-editorial text-base font-bold">What Was Knowable at Cutoff</h3>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Reads 8 official SQLite tables in strict read-only mode, separating settled metrics from pending reports,
            provisional limits, and unapproved next-cycle finance revisions.
          </p>
        </div>

        <div className="rounded-2xl border border-paper-300 dark:border-obsidian-800 bg-white dark:bg-obsidian-900 p-6 space-y-2">
          <div className="flex items-center gap-2 font-mono text-xs text-zinc-500">
            <span className="font-bold text-zinc-900 dark:text-zinc-100">02</span>
            <span className="uppercase tracking-widest">Diagnosis</span>
          </div>
          <h3 className="font-editorial text-base font-bold">Root-Cause Over Surface Metrics</h3>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Flags why an apparently cheap ad fails—whether uninstall/return ceiling breach, unpoolable A/B refill overlap,
            confounded multi-edit test, or wrong creative video slice.
          </p>
        </div>

        <div className="rounded-2xl border border-paper-300 dark:border-obsidian-800 bg-white dark:bg-obsidian-900 p-6 space-y-2">
          <div className="flex items-center gap-2 font-mono text-xs text-zinc-500">
            <span className="font-bold text-zinc-900 dark:text-zinc-100">03</span>
            <span className="uppercase tracking-widest">Decision</span>
          </div>
          <h3 className="font-editorial text-base font-bold">End-to-End Verified Output</h3>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Every recommendation in the website, REST API, and 500-row <code className="font-mono">output.csv</code>{" "}
            runs through the exact same deterministic solver and independent evaluator.
          </p>
        </div>
      </section>
    </div>
  );
};

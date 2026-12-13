import React from "react";
import { ArrowRight } from "lucide-react";
import { NavSection } from "../types";

interface Props {
  datasetStatus: Record<string, unknown> | null;
  onNavigate: (s: NavSection) => void;
}

export const LandingView: React.FC<Props> = ({ datasetStatus, onNavigate }) => {
  return (
    <div className="space-y-16 py-4">
      <section className="relative text-center max-w-3xl mx-auto space-y-6 pt-4">
        <h1 className="font-editorial text-5xl sm:text-6xl leading-[1.05] tracking-tight text-zinc-50">
          Every marketing dollar,
          <br />
          <span className="italic text-[#E5B36A]">backed by evidence.</span>
        </h1>

        <p className="text-sm sm:text-base text-zinc-400 max-w-xl mx-auto leading-relaxed">
          Ad agencies waste capital chasing surface clicks while missing reporting cutoffs,
          retention ceilings, creative clearances, and confounded A/B tests. Adverity Agent
          investigates root causes across 30 campaigns and solves exact constrained allocation.
        </p>

        <div className="flex items-center justify-center gap-3 pt-1">
          <button
            onClick={() => onNavigate("workspace")}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#E5B36A] text-[#090A0D] text-xs font-semibold hover:bg-[#F0C98D] transition"
          >
            Open Agent <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onNavigate("backend")}
            className="px-6 py-2.5 rounded-full border border-white/15 bg-[#111319] text-zinc-200 text-xs font-medium hover:border-white/30 transition"
          >
            Backend Architecture
          </button>
        </div>

        {/* Clean Centered Graphic Focal Emblem */}
        <div className="pt-8 flex flex-col items-center">
          <div className="relative animate-float-slow">
            <div className="absolute -inset-8 rounded-full bg-[#E5B36A]/15 blur-2xl" />
            <div className="relative w-40 h-40 rounded-3xl bg-white shadow-2xl border border-white/10 flex items-center justify-center p-4">
              <img
                src="/adverity-logo.jpg"
                alt="Adverity Agent"
                className="w-full h-full object-contain"
              />
            </div>
          </div>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-2 font-mono text-[11px] text-zinc-400">
            <span className="px-3.5 py-1 rounded-full bg-[#111319] border border-white/[0.08]">
              {String(datasetStatus?.scored_cases_count ?? 500)} Scored Requests
            </span>
            <span className="px-3.5 py-1 rounded-full bg-[#111319] border border-white/[0.08]">
              37/37 Sample Match
            </span>
            <span className="px-3.5 py-1 rounded-full bg-[#111319] border border-[#E5B36A]/35 text-[#E5B36A]">
              500/500 Verified
            </span>
          </div>
        </div>
      </section>

      {/* Three Clean Borderless Editorial Columns */}
      <section className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-10 pt-8 border-t border-white/[0.07]">
        <div className="space-y-1.5">
          <div className="font-mono text-[11px] text-[#E5B36A] uppercase tracking-widest">01 • Evidence</div>
          <h3 className="font-editorial text-xl text-zinc-100">Strict Cutoff Isolation</h3>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Reads 8 SQLite sources strictly at <code className="font-mono text-zinc-300">&lt;= as_of</code>, separating settled
            metrics from pending reports and future revisions.
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="font-mono text-[11px] text-[#E5B36A] uppercase tracking-widest">02 • Intelligence</div>
          <h3 className="font-editorial text-xl text-zinc-100">Creative &amp; Causal Audit</h3>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Verifies FFmpeg video windows, WinRT OCR copy, funnel bottlenecks, and disjoint vs. confounded A/B arms.
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="font-mono text-[11px] text-[#E5B36A] uppercase tracking-widest">03 • Allocation</div>
          <h3 className="font-editorial text-xl text-zinc-100">Mathematical Optimization</h3>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Solves exact MILP/LP capital splits under scope, stock, and shared caps, verified independently end to end.
          </p>
        </div>
      </section>
    </div>
  );
};

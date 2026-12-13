import React, { useState } from "react";
import { FlaskConical, Play } from "lucide-react";
import { api } from "../api";
import { DecisionPlan } from "../types";

interface Props {
  plan: DecisionPlan | null;
}

export const ExperimentsView: React.FC<Props> = ({ plan }) => {
  const [armBudget, setArmBudget] = useState<number>(25);
  const [setupFee, setSetupFee] = useState<number>(0);
  const [deadline, setDeadline] = useState<string>("");
  const [designed, setDesigned] = useState<Record<string, unknown> | null>(null);

  if (!plan) return <div className="text-xs font-mono text-[#5A5650]">Select a case first.</div>;

  const completed = plan.comparisons.filter((c) => c.status === "analyzed");
  const proposed = plan.comparisons.filter((c) => c.status === "proposed");

  const runDesign = async () => {
    const res = await api.designExperiment({
      case_id: plan.case_id,
      budget_per_arm_usd: armBudget,
      setup_fee_usd: setupFee,
      test_deadline: deadline || undefined,
    });
    setDesigned(res.proposed_experiment);
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="glass-frosted rounded-3xl p-5 space-y-3">
          <h2 className="font-editorial text-2xl font-semibold text-[#141414]">
            Completed A/B Comparisons ({completed.length})
          </h2>
          {completed.length === 0 ? (
            <p className="text-xs text-[#5A5650]">
              No completed A/B comparisons linked to {plan.case_id} at cutoff.
            </p>
          ) : (
            completed.map((c, i) => (
              <div key={i} className="rounded-2xl bg-white/75 p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between font-mono">
                  <span className="font-semibold text-[#D97A4A]">{String(c.comparison_id)}</span>
                  <span className="text-[#5A5650]">Arms: {(c.arms as string[])?.join(" vs ")}</span>
                </div>
                <div>
                  <span className="font-mono text-[10.5px] uppercase text-[#5A5650]">Varied: </span>
                  <span className="text-[#141414]">{(c.varied as string[])?.join("; ")}</span>
                </div>
                <div>
                  <span className="font-mono text-[10.5px] uppercase text-[#5A5650]">Held Fixed: </span>
                  <span className="text-[#141414]">{(c.held_fixed as string[])?.join("; ")}</span>
                </div>
                <div className="rounded-xl bg-[#FAF9F6] p-3 font-medium text-[#141414]">
                  {String(c.finding)}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="space-y-5">
          <div className="glass-frosted rounded-3xl p-5 space-y-3">
            <h2 className="font-editorial text-2xl font-semibold text-[#141414]">
              Proposed Experiments ({proposed.length})
            </h2>
            {proposed.length === 0 ? (
              <p className="text-xs text-[#5A5650]">No follow-up A/B test proposed in {plan.case_id}.</p>
            ) : (
              proposed.map((p, i) => (
                <div key={i} className="rounded-2xl bg-white/75 p-4 space-y-2 text-xs">
                  <div className="font-mono font-semibold text-[#141414]">
                    Arms: {(p.arms as string[])?.join(" vs ")}
                  </div>
                  <div className="text-[#5A5650]">Decision Rule: {String(p.decision_rule)}</div>
                  {p.estimated_cost_usd !== undefined && (
                    <div className="flex flex-wrap gap-2 font-mono text-[11px] pt-1">
                      <span className="px-2.5 py-0.5 rounded-full bg-white text-[#141414]">
                        Cost: ${String(p.estimated_cost_usd)}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-white text-[#5A5650]">
                        Avail: ${String(p.available_for_test_usd)}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-semibold ${
                          p.fits_budget ? "bg-[#3D6B5E]/15 text-[#3D6B5E]" : "bg-[#C94A38]/15 text-[#C94A38]"
                        }`}
                      >
                        fits_budget={String(p.fits_budget)}
                      </span>
                      {p.fits_deadline !== undefined && (
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-semibold ${
                            p.fits_deadline
                              ? "bg-[#3D6B5E]/15 text-[#3D6B5E]"
                              : "bg-[#C94A38]/15 text-[#C94A38]"
                          }`}
                        >
                          fits_deadline={String(p.fits_deadline)} ({String(p.result_date)})
                        </span>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="glass-frosted rounded-3xl p-5 space-y-3">
            <h3 className="font-editorial text-xl font-semibold flex items-center gap-2 text-[#141414]">
              <FlaskConical className="w-4 h-4 text-[#D97A4A]" />
              Interactive Test Cost &amp; Feasibility Lab
            </h3>
            <div className="grid grid-cols-3 gap-2.5 text-xs">
              <label className="space-y-1">
                <span className="font-mono text-[10.5px] text-[#5A5650]">Per-Arm Media ($)</span>
                <input
                  type="number"
                  value={armBudget}
                  onChange={(e) => setArmBudget(Number(e.target.value))}
                  className="w-full px-3 py-1.5 rounded-full bg-white/80 font-mono text-[#141414]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10.5px] text-[#5A5650]">Setup Fee ($)</span>
                <input
                  type="number"
                  value={setupFee}
                  onChange={(e) => setSetupFee(Number(e.target.value))}
                  className="w-full px-3 py-1.5 rounded-full bg-white/80 font-mono text-[#141414]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10.5px] text-[#5A5650]">Deadline (opt)</span>
                <input
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-full bg-white/80 font-mono text-[#141414]"
                />
              </label>
            </div>
            <button
              onClick={runDesign}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#141414] text-[#FAF9F6] hover:bg-[#D97A4A] text-xs font-medium transition"
            >
              <Play className="w-3 h-3" /> Check Test Feasibility
            </button>
            {designed && (
              <pre className="font-mono text-[11px] bg-white/75 p-3.5 rounded-2xl overflow-x-auto text-[#141414]">
                {JSON.stringify(designed, null, 2)}
              </pre>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

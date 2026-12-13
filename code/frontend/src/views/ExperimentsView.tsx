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

  if (!plan) return <div className="text-xs text-[#A3A3A3]">Select a case first.</div>;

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
        <div className="glass-frosted rounded-xl p-5 space-y-3">
          <h2 className="font-editorial text-xl font-bold text-[#F5F5F5]">
            Completed A/B Comparisons ({completed.length})
          </h2>
          {completed.length === 0 ? (
            <p className="text-xs text-[#A3A3A3]">No completed A/B comparisons linked to {plan.case_id} at cutoff.</p>
          ) : (
            completed.map((c, i) => (
              <div key={i} className="rounded-lg bg-white/[0.04] p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#FFFFFF]">{String(c.comparison_id)}</span>
                  <span className="text-[#A3A3A3]">Arms: {(c.arms as string[])?.join(" vs ")}</span>
                </div>
                <div>
                  <span className="text-[11px] text-[#A3A3A3]">Varied: </span>
                  <span className="text-[#F5F5F5]">{(c.varied as string[])?.join("; ")}</span>
                </div>
                <div>
                  <span className="text-[11px] text-[#A3A3A3]">Held Fixed: </span>
                  <span className="text-[#F5F5F5]">{(c.held_fixed as string[])?.join("; ")}</span>
                </div>
                <div className="rounded-xl bg-white/[0.04] p-3 font-medium text-[#F5F5F5]">
                  {String(c.finding)}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="space-y-5">
          <div className="glass-frosted rounded-xl p-5 space-y-3">
            <h2 className="font-editorial text-xl font-bold text-[#F5F5F5]">
              Proposed Experiments ({proposed.length})
            </h2>
            {proposed.length === 0 ? (
              <p className="text-xs text-[#A3A3A3]">No follow-up A/B test proposed in {plan.case_id}.</p>
            ) : (
              proposed.map((p, i) => (
                <div key={i} className="rounded-lg bg-white/[0.04] p-4 space-y-2 text-xs tabular-nums">
                  <div className="font-semibold text-[#F5F5F5]">Arms: {(p.arms as string[])?.join(" vs ")}</div>
                  <div className="text-[#A3A3A3]">Decision Rule: {String(p.decision_rule)}</div>
                  {p.estimated_cost_usd !== undefined && (
                    <div className="flex flex-wrap gap-2 text-[11px] pt-1">
                      <span className="px-2.5 py-0.5 rounded-lg bg-white/[0.06] text-[#F5F5F5]">
                        Cost: ${String(p.estimated_cost_usd)}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-lg bg-white/[0.06] text-[#A3A3A3]">
                        Avail: ${String(p.available_for_test_usd)}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-lg font-semibold ${
                          p.fits_budget ? "bg-[#E5E5E5]/15 text-[#E5E5E5]" : "bg-[#737373]/15 text-[#737373]"
                        }`}
                      >
                        fits_budget={String(p.fits_budget)}
                      </span>
                      {p.fits_deadline !== undefined && (
                        <span
                          className={`px-2.5 py-0.5 rounded-lg font-semibold ${
                            p.fits_deadline ? "bg-[#E5E5E5]/15 text-[#E5E5E5]" : "bg-[#737373]/15 text-[#737373]"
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

          <div className="glass-frosted rounded-xl p-5 space-y-3">
            <h3 className="font-editorial text-lg font-bold flex items-center gap-2 text-[#F5F5F5]">
              <FlaskConical className="w-4 h-4 text-[#FFFFFF]" />
              Interactive Test Cost &amp; Feasibility Lab
            </h3>
            <div className="grid grid-cols-3 gap-2.5 text-xs tabular-nums">
              <label className="space-y-1">
                <span className="text-[11px] text-[#A3A3A3]">Per-Arm Media ($)</span>
                <input
                  type="number"
                  value={armBudget}
                  onChange={(e) => setArmBudget(Number(e.target.value))}
                  className="w-full px-3 py-1.5 rounded-lg bg-[#161616] text-[#F5F5F5]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[#A3A3A3]">Setup Fee ($)</span>
                <input
                  type="number"
                  value={setupFee}
                  onChange={(e) => setSetupFee(Number(e.target.value))}
                  className="w-full px-3 py-1.5 rounded-lg bg-[#161616] text-[#F5F5F5]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[#A3A3A3]">Deadline (opt)</span>
                <input
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-[#161616] text-[#F5F5F5]"
                />
              </label>
            </div>
            <button
              onClick={runDesign}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FFFFFF] text-[#0A0A0A] hover:bg-[#E5E5E5] text-xs font-semibold transition"
            >
              <Play className="w-3 h-3" /> Check Test Feasibility
            </button>
            {designed && (
              <pre className="text-[11px] bg-white/[0.04] p-3.5 rounded-lg overflow-x-auto text-[#F5F5F5]">
                {JSON.stringify(designed, null, 2)}
              </pre>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

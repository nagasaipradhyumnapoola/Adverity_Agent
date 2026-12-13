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

  if (!plan) return <div className="text-xs font-mono text-zinc-500">Select a case first.</div>;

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
        {/* Completed Comparisons */}
        <div className="rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-950 p-5 space-y-3">
          <h2 className="font-editorial text-base font-bold">Completed A/B Comparisons ({completed.length})</h2>
          {completed.length === 0 ? (
            <p className="text-xs text-zinc-500">No completed A/B comparisons linked to {plan.case_id} at cutoff.</p>
          ) : (
            completed.map((c, i) => (
              <div key={i} className="rounded-lg border border-paper-200 dark:border-obsidian-800 p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between font-mono">
                  <span className="font-bold text-emerald-700 dark:text-emerald-400">{String(c.comparison_id)}</span>
                  <span className="text-zinc-500">Arms: {(c.arms as string[])?.join(" vs ")}</span>
                </div>
                <div>
                  <span className="font-mono text-[10.5px] uppercase text-zinc-500">Varied: </span>
                  <span>{(c.varied as string[])?.join("; ")}</span>
                </div>
                <div>
                  <span className="font-mono text-[10.5px] uppercase text-zinc-500">Held Fixed: </span>
                  <span>{(c.held_fixed as string[])?.join("; ")}</span>
                </div>
                <div className="rounded bg-paper-50 dark:bg-obsidian-900 p-2.5 border border-paper-200 dark:border-obsidian-800 font-medium">
                  {String(c.finding)}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Proposed Experiments + Feasibility Lab */}
        <div className="space-y-4">
          <div className="rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-950 p-5 space-y-3">
            <h2 className="font-editorial text-base font-bold">Proposed Experiments ({proposed.length})</h2>
            {proposed.length === 0 ? (
              <p className="text-xs text-zinc-500">No follow-up A/B test proposed in {plan.case_id}.</p>
            ) : (
              proposed.map((p, i) => (
                <div key={i} className="rounded-lg border border-paper-200 dark:border-obsidian-800 p-3.5 space-y-2 text-xs">
                  <div className="font-mono font-bold">Arms: {(p.arms as string[])?.join(" vs ")}</div>
                  <div>Decision Rule: {String(p.decision_rule)}</div>
                  {p.estimated_cost_usd !== undefined && (
                    <div className="flex flex-wrap gap-2 font-mono text-[11px] pt-1">
                      <span className="px-2 py-0.5 rounded bg-paper-200 dark:bg-obsidian-800">
                        Cost: ${String(p.estimated_cost_usd)}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-paper-200 dark:bg-obsidian-800">
                        Post-Rollout Avail: ${String(p.available_for_test_usd)}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded font-bold ${
                          p.fits_budget ? "bg-emerald-500/15 text-emerald-700" : "bg-red-500/15 text-red-700"
                        }`}
                      >
                        fits_budget={String(p.fits_budget)}
                      </span>
                      {p.fits_deadline !== undefined && (
                        <span
                          className={`px-2 py-0.5 rounded font-bold ${
                            p.fits_deadline ? "bg-emerald-500/15 text-emerald-700" : "bg-red-500/15 text-red-700"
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

          <div className="rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-950 p-5 space-y-3">
            <h3 className="font-editorial text-sm font-bold flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-blue-600" />
              Interactive Test Cost &amp; Feasibility Calculator
            </h3>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <label className="space-y-1">
                <span className="font-mono text-[10.5px] text-zinc-500">Per-Arm Media ($)</span>
                <input
                  type="number"
                  value={armBudget}
                  onChange={(e) => setArmBudget(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded border border-paper-300 dark:border-obsidian-700 bg-paper-50 dark:bg-obsidian-900 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10.5px] text-zinc-500">Setup Fee ($)</span>
                <input
                  type="number"
                  value={setupFee}
                  onChange={(e) => setSetupFee(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded border border-paper-300 dark:border-obsidian-700 bg-paper-50 dark:bg-obsidian-900 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10.5px] text-zinc-500">Deadline (opt)</span>
                <input
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded border border-paper-300 dark:border-obsidian-700 bg-paper-50 dark:bg-obsidian-900 font-mono"
                />
              </label>
            </div>
            <button
              onClick={runDesign}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 text-white dark:bg-emerald-500 dark:text-obsidian-950 text-xs font-medium"
            >
              <Play className="w-3 h-3" /> Check Test Feasibility
            </button>
            {designed && (
              <pre className="font-mono text-[11px] bg-paper-50 dark:bg-obsidian-900 p-3 rounded border border-paper-200 dark:border-obsidian-800 overflow-x-auto">
                {JSON.stringify(designed, null, 2)}
              </pre>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from "react";
import { Sliders, TrendingUp } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api";
import { DecisionPlan } from "../types";

interface Props {
  plan: DecisionPlan | null;
}

export const BudgetView: React.FC<Props> = ({ plan }) => {
  const [simBudget, setSimBudget] = useState<number>(plan?.budget_usd ?? 180);
  const [simLimit, setSimLimit] = useState<number>(plan?.intent.secondary_limit_pct ?? 10);
  const [excludedAds, setExcludedAds] = useState<string[]>([]);
  const [simResult, setSimResult] = useState<Awaited<ReturnType<typeof api.optimize>> | null>(null);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (plan) {
      setSimBudget(plan.budget_usd);
      setSimLimit(plan.intent.secondary_limit_pct);
      setExcludedAds([]);
      setSimResult(null);
    }
  }, [plan]);

  if (!plan) {
    return <div className="text-xs font-mono text-zinc-500">Select a case to view Budget Intelligence.</div>;
  }

  const allocLookup = new Map<string, number>();
  for (const a of plan.allocations) {
    allocLookup.set(`${a.ad_variant_id}|${a.scope.scope_id}`, a.allocation_usd);
  }

  const runSimulation = async () => {
    setRunning(true);
    try {
      const res = await api.optimize({
        case_id: plan.case_id,
        budget_usd: simBudget,
        secondary_limit_pct: simLimit,
        excluded_ad_ids: excludedAds,
      });
      setSimResult(res);
    } finally {
      setRunning(false);
    }
  };

  const chartData = plan.candidates.map((c) => ({
    label: `${c.ad_variant_id} (${c.region || c.scope_id})`,
    allocated: allocLookup.get(`${c.ad_variant_id}|${c.scope_id}`) || 0,
    cap: c.effective_ad_cap_usd != null ? Math.min(c.scope_cap_usd, c.effective_ad_cap_usd) : c.scope_cap_usd,
  }));

  const uniqueAds = Array.from(new Set(plan.candidates.map((c) => c.ad_variant_id)));

  return (
    <div className="space-y-5">
      {/* Compact Analytical Allocation Table */}
      <div className="rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-950 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-paper-300 dark:border-obsidian-700 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-editorial text-base font-bold">Capital Allocation Ledger • {plan.case_id}</h2>
            <p className="text-xs text-zinc-500">
              Budget: ${plan.budget_usd} • Allocated: $
              {plan.allocations.reduce((s, a) => s + a.allocation_usd, 0)} • Unallocated: $
              {plan.unallocated_budget_usd}
            </p>
          </div>
          <span className="font-mono text-xs px-2.5 py-1 rounded bg-paper-200 dark:bg-obsidian-800">
            {plan.intent.objective}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-paper-50 dark:bg-obsidian-900 border-b border-paper-300 dark:border-obsidian-700 text-left font-mono text-[10px] text-zinc-500 uppercase">
              <tr>
                <th className="px-2.5 py-2">Ad</th>
                <th className="px-2.5 py-2">Market / Audience</th>
                <th className="px-2.5 py-2">Placement</th>
                <th className="px-2.5 py-2">Primary</th>
                <th className="px-2.5 py-2">Secondary</th>
                <th className="px-2.5 py-2">Cap</th>
                <th className="px-2.5 py-2">Funded</th>
                <th className="px-2.5 py-2">Status / Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-paper-200 dark:divide-obsidian-800">
              {plan.candidates.map((c) => {
                const funded = allocLookup.get(`${c.ad_variant_id}|${c.scope_id}`) || 0;
                const cap =
                  c.effective_ad_cap_usd != null
                    ? Math.min(c.scope_cap_usd, c.effective_ad_cap_usd)
                    : c.scope_cap_usd;
                return (
                  <tr key={`${c.ad_variant_id}_${c.scope_id}`} className="hover:bg-paper-50/70 dark:hover:bg-obsidian-900/60">
                    <td className="px-2.5 py-2 font-mono font-semibold whitespace-nowrap">{c.ad_variant_id}</td>
                    <td className="px-2.5 py-2">
                      <div className="font-medium">{c.region || c.country || c.scope_id}</div>
                      <div className="text-[10.5px] text-zinc-500 truncate max-w-[140px]">{c.audience}</div>
                    </td>
                    <td className="px-2.5 py-2 font-mono text-[10.5px] whitespace-nowrap">
                      {c.platform} / {c.channel}
                    </td>
                    <td className="px-2.5 py-2 font-mono whitespace-nowrap">
                      {c.primary.value !== null ? `${c.primary.value} ${c.primary.unit}` : c.primary.status}
                    </td>
                    <td className="px-2.5 py-2 font-mono whitespace-nowrap">
                      <span
                        className={
                          c.secondary.meets_limit === true
                            ? "text-emerald-600 dark:text-emerald-400"
                            : c.secondary.meets_limit === false
                            ? "text-red-600 dark:text-red-400"
                            : "text-amber-600"
                        }
                      >
                        {c.secondary.value !== null ? `${c.secondary.value}%` : c.secondary.status}
                      </span>
                    </td>
                    <td className="px-2.5 py-2 font-mono whitespace-nowrap">${cap}</td>
                    <td className="px-2.5 py-2 font-mono font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      ${funded}
                    </td>
                    <td className="px-2.5 py-2">
                      {funded > 0 ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono text-[10px]">
                          FUNDED
                        </span>
                      ) : c.eligible_for_funding ? (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 font-mono text-[10px]">
                          HELD (CAPACITY)
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-red-500/12 text-red-700 dark:text-red-300 font-mono text-[10px]">
                          {c.rejection_reasons.join(", ")}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Chart + Interactive What-If Simulator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-950 p-4">
          <h3 className="font-editorial text-sm font-bold mb-3 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-600" />
            Allocation vs Scope/Ad Cap (USD)
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="allocated" name="Funded ($)" fill="#10B981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="cap" name="Max Cap ($)" fill="#94A3B8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-950 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-editorial text-sm font-bold flex items-center gap-2">
              <Sliders className="w-4 h-4 text-blue-600" />
              Live MILP/LP What-If Simulator
            </h3>
            <button
              onClick={runSimulation}
              disabled={running}
              className="px-3 py-1.5 rounded-lg bg-zinc-900 text-white dark:bg-emerald-500 dark:text-obsidian-950 text-xs font-medium"
            >
              {running ? "Solving..." : "Re-solve Optimization"}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-mono text-[11px] text-zinc-500">Scenario Budget ($): {simBudget}</span>
              <input
                type="range"
                min={0}
                max={Math.max(400, plan.budget_usd * 2)}
                value={simBudget}
                onChange={(e) => setSimBudget(Number(e.target.value))}
                className="w-full"
              />
            </label>
            <label className="space-y-1">
              <span className="font-mono text-[11px] text-zinc-500">
                Guardrail ({plan.intent.secondary_operator}): {simLimit}%
              </span>
              <input
                type="range"
                min={1}
                max={100}
                value={simLimit}
                onChange={(e) => setSimLimit(Number(e.target.value))}
                className="w-full"
              />
            </label>
          </div>

          <div>
            <div className="font-mono text-[11px] text-zinc-500 mb-1">Exclude Ad Variants:</div>
            <div className="flex flex-wrap gap-1.5">
              {uniqueAds.map((aid) => {
                const ex = excludedAds.includes(aid);
                return (
                  <button
                    key={aid}
                    onClick={() =>
                      setExcludedAds((prev) => (ex ? prev.filter((x) => x !== aid) : [...prev, aid]))
                    }
                    className={`px-2 py-0.5 rounded font-mono text-[11px] border ${
                      ex
                        ? "bg-red-500/15 border-red-500 text-red-700 dark:text-red-300"
                        : "border-paper-300 dark:border-obsidian-700"
                    }`}
                  >
                    {aid} {ex ? "✕" : ""}
                  </button>
                );
              })}
            </div>
          </div>

          {simResult && (
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-paper-200 dark:border-obsidian-800 text-xs">
              <div className="rounded-lg bg-paper-50 dark:bg-obsidian-900 p-2.5">
                <div className="font-mono text-[10px] text-zinc-500 uppercase">Baseline</div>
                <div className="font-mono mt-1">Unalloc: ${simResult.baseline.unallocated_budget_usd}</div>
                {simResult.baseline.allocations.map((a, i) => (
                  <div key={i} className="font-mono text-[11px]">
                    {a.ad_variant_id} ({a.scope.scope_id}): ${a.allocation_usd}
                  </div>
                ))}
              </div>
              <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 p-2.5">
                <div className="font-mono text-[10px] text-emerald-700 dark:text-emerald-300 uppercase">
                  Simulated ({simResult.simulated.solver_method})
                </div>
                <div className="font-mono mt-1">
                  Unalloc: ${simResult.simulated.unallocated_budget_usd} • Est. Outcomes:{" "}
                  {simResult.simulated.projected_outcomes}
                </div>
                {simResult.simulated.allocations.map((a, i) => (
                  <div key={i} className="font-mono text-[11px]">
                    {a.ad_variant_id} ({a.scope.scope_id}): ${a.allocation_usd}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

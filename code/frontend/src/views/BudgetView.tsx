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
    return <div className="text-xs text-[#9E978D]">Select a case to view Budget Intelligence.</div>;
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
      <div className="glass-frosted rounded-3xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-editorial text-xl font-bold text-[#FAF9F6]">
              Capital Allocation Ledger · {plan.case_id}
            </h2>
            <p className="text-xs text-[#9E978D] tabular-nums">
              Budget: ${plan.budget_usd} · Allocated: $
              {plan.allocations.reduce((s, a) => s + a.allocation_usd, 0)} · Unallocated Reserve: $
              {plan.unallocated_budget_usd}
            </p>
          </div>
          <span className="text-xs px-3 py-1 rounded-full bg-white/[0.06] text-[#F9B98A] font-medium">
            {plan.intent.objective}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-white/[0.03] border-b border-white/[0.06] text-left text-[11px] text-[#9E978D]">
              <tr>
                <th className="px-3 py-2.5 font-medium">Ad</th>
                <th className="px-3 py-2.5 font-medium">Market / Audience</th>
                <th className="px-3 py-2.5 font-medium">Placement</th>
                <th className="px-3 py-2.5 font-medium">Primary</th>
                <th className="px-3 py-2.5 font-medium">Secondary</th>
                <th className="px-3 py-2.5 font-medium">Cap</th>
                <th className="px-3 py-2.5 font-medium">Funded</th>
                <th className="px-3 py-2.5 font-medium">Status / Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05] tabular-nums">
              {plan.candidates.map((c) => {
                const funded = allocLookup.get(`${c.ad_variant_id}|${c.scope_id}`) || 0;
                const cap =
                  c.effective_ad_cap_usd != null
                    ? Math.min(c.scope_cap_usd, c.effective_ad_cap_usd)
                    : c.scope_cap_usd;
                return (
                  <tr key={`${c.ad_variant_id}_${c.scope_id}`} className="hover:bg-white/[0.03] transition">
                    <td className="px-3 py-2.5 font-semibold whitespace-nowrap text-[#FAF9F6]">
                      {c.ad_variant_id}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-[#FAF9F6]">{c.region || c.country || c.scope_id}</div>
                      <div className="text-[11px] text-[#9E978D] truncate max-w-[140px]">{c.audience}</div>
                    </td>
                    <td className="px-3 py-2.5 text-[11px] text-[#9E978D] whitespace-nowrap">
                      {c.platform} / {c.channel}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap text-[#FAF9F6]">
                      {c.primary.value !== null ? `${c.primary.value} ${c.primary.unit}` : c.primary.status}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span
                        className={
                          c.secondary.meets_limit === true
                            ? "text-[#63A38E] font-medium"
                            : c.secondary.meets_limit === false
                            ? "text-[#E06C5A] font-medium"
                            : "text-[#F9B98A] font-medium"
                        }
                      >
                        {c.secondary.value !== null ? `${c.secondary.value}%` : c.secondary.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap text-[#9E978D]">${cap}</td>
                    <td className="px-3 py-2.5 font-bold text-[#F9B98A] whitespace-nowrap">${funded}</td>
                    <td className="px-3 py-2.5">
                      {funded > 0 ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#63A38E]/15 text-[#63A38E] text-[10px] font-semibold">
                          FUNDED
                        </span>
                      ) : c.eligible_for_funding ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#F9B98A]/20 text-[#F9B98A] text-[10px]">
                          HELD (CAPACITY)
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#E06C5A]/15 text-[#E06C5A] text-[10px]">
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 glass-frosted rounded-3xl p-5">
          <h3 className="font-editorial text-lg font-bold mb-3 flex items-center gap-2 text-[#FAF9F6]">
            <TrendingUp className="w-4 h-4 text-[#F9B98A]" />
            Allocation vs Scope/Ad Cap (USD)
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(250,249,246,0.08)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#9E978D" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: "#9E978D" }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    background: "#1C1B19",
                    border: "1px solid rgba(250,249,246,0.12)",
                    borderRadius: "12px",
                    fontSize: "12px",
                    color: "#FAF9F6",
                  }}
                />
                <Bar dataKey="allocated" name="Funded ($)" fill="#F9B98A" radius={[6, 6, 0, 0]} />
                <Bar dataKey="cap" name="Max Cap ($)" fill="#5A5650" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 glass-frosted rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-editorial text-lg font-bold flex items-center gap-2 text-[#FAF9F6]">
              <Sliders className="w-4 h-4 text-[#F9B98A]" />
              Live MILP/LP What-If Simulator
            </h3>
            <button
              onClick={runSimulation}
              disabled={running}
              className="px-4 py-1.5 rounded-full bg-[#F9B98A] text-[#141414] hover:bg-[#FDDCBF] text-xs font-semibold transition"
            >
              {running ? "Solving..." : "Re-solve Optimization"}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-4 text-xs tabular-nums">
            <label className="space-y-1.5">
              <span className="text-[11px] text-[#9E978D]">Scenario Budget: ${simBudget}</span>
              <input
                type="range"
                min={0}
                max={Math.max(400, plan.budget_usd * 2)}
                value={simBudget}
                onChange={(e) => setSimBudget(Number(e.target.value))}
                className="w-full accent-[#F9B98A]"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-[11px] text-[#9E978D]">
                Guardrail ({plan.intent.secondary_operator}): {simLimit}%
              </span>
              <input
                type="range"
                min={1}
                max={100}
                value={simLimit}
                onChange={(e) => setSimLimit(Number(e.target.value))}
                className="w-full accent-[#F9B98A]"
              />
            </label>
          </div>

          <div>
            <div className="text-[11px] text-[#9E978D] mb-1.5">Exclude Ad Variants:</div>
            <div className="flex flex-wrap gap-1.5">
              {uniqueAds.map((aid) => {
                const ex = excludedAds.includes(aid);
                return (
                  <button
                    key={aid}
                    onClick={() =>
                      setExcludedAds((prev) => (ex ? prev.filter((x) => x !== aid) : [...prev, aid]))
                    }
                    className={`px-2.5 py-1 rounded-full text-[11px] transition ${
                      ex
                        ? "bg-[#E06C5A]/20 text-[#E06C5A] font-semibold"
                        : "bg-white/[0.06] text-[#FAF9F6] hover:bg-white/[0.12]"
                    }`}
                  >
                    {aid} {ex ? "✕" : ""}
                  </button>
                );
              })}
            </div>
          </div>

          {simResult && (
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/[0.06] text-xs tabular-nums">
              <div className="rounded-2xl bg-white/[0.04] p-3">
                <div className="text-[11px] text-[#9E978D]">Baseline</div>
                <div className="mt-1 text-[#FAF9F6]">Unalloc: ${simResult.baseline.unallocated_budget_usd}</div>
                {simResult.baseline.allocations.map((a, i) => (
                  <div key={i} className="text-[11px] text-[#9E978D]">
                    {a.ad_variant_id} ({a.scope.scope_id}): ${a.allocation_usd}
                  </div>
                ))}
              </div>
              <div className="rounded-2xl bg-[#F9B98A]/15 p-3">
                <div className="text-[11px] text-[#F9B98A] font-semibold">
                  Simulated ({simResult.simulated.solver_method})
                </div>
                <div className="mt-1 text-[#FAF9F6]">
                  Unalloc: ${simResult.simulated.unallocated_budget_usd} · Orders:{" "}
                  {simResult.simulated.projected_outcomes}
                </div>
                {simResult.simulated.allocations.map((a, i) => (
                  <div key={i} className="text-[11px] text-[#FAF9F6]">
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

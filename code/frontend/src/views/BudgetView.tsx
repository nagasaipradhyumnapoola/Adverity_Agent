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
    return <div className="text-xs font-mono text-[#5A5650]">Select a case to view Budget Intelligence.</div>;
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
        <div className="px-6 py-4 border-b border-[#141414]/8 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-editorial text-2xl font-semibold text-[#141414]">
              Capital Allocation Ledger · {plan.case_id}
            </h2>
            <p className="text-xs text-[#5A5650]">
              Budget: ${plan.budget_usd} · Allocated: $
              {plan.allocations.reduce((s, a) => s + a.allocation_usd, 0)} · Unallocated Reserve: $
              {plan.unallocated_budget_usd}
            </p>
          </div>
          <span className="font-mono text-xs px-3 py-1 rounded-full bg-white/80 text-[#141414]">
            {plan.intent.objective}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-white/60 border-b border-[#141414]/8 text-left font-mono text-[10px] text-[#5A5650] uppercase">
              <tr>
                <th className="px-3 py-2.5">Ad</th>
                <th className="px-3 py-2.5">Market / Audience</th>
                <th className="px-3 py-2.5">Placement</th>
                <th className="px-3 py-2.5">Primary</th>
                <th className="px-3 py-2.5">Secondary</th>
                <th className="px-3 py-2.5">Cap</th>
                <th className="px-3 py-2.5">Funded</th>
                <th className="px-3 py-2.5">Status / Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#141414]/6">
              {plan.candidates.map((c) => {
                const funded = allocLookup.get(`${c.ad_variant_id}|${c.scope_id}`) || 0;
                const cap =
                  c.effective_ad_cap_usd != null
                    ? Math.min(c.scope_cap_usd, c.effective_ad_cap_usd)
                    : c.scope_cap_usd;
                return (
                  <tr key={`${c.ad_variant_id}_${c.scope_id}`} className="hover:bg-white/45 transition">
                    <td className="px-3 py-2.5 font-mono font-semibold whitespace-nowrap text-[#141414]">
                      {c.ad_variant_id}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-[#141414]">{c.region || c.country || c.scope_id}</div>
                      <div className="text-[10.5px] text-[#5A5650] truncate max-w-[140px]">{c.audience}</div>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[10.5px] text-[#5A5650] whitespace-nowrap">
                      {c.platform} / {c.channel}
                    </td>
                    <td className="px-3 py-2.5 font-mono whitespace-nowrap text-[#141414]">
                      {c.primary.value !== null ? `${c.primary.value} ${c.primary.unit}` : c.primary.status}
                    </td>
                    <td className="px-3 py-2.5 font-mono whitespace-nowrap">
                      <span
                        className={
                          c.secondary.meets_limit === true
                            ? "text-[#3D6B5E] font-medium"
                            : c.secondary.meets_limit === false
                            ? "text-[#C94A38] font-medium"
                            : "text-[#D97A4A] font-medium"
                        }
                      >
                        {c.secondary.value !== null ? `${c.secondary.value}%` : c.secondary.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono whitespace-nowrap text-[#5A5650]">${cap}</td>
                    <td className="px-3 py-2.5 font-mono font-bold text-[#D97A4A] whitespace-nowrap">
                      ${funded}
                    </td>
                    <td className="px-3 py-2.5">
                      {funded > 0 ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#3D6B5E]/12 text-[#3D6B5E] font-mono text-[10px] font-semibold">
                          FUNDED
                        </span>
                      ) : c.eligible_for_funding ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#F9B98A]/30 text-[#141414] font-mono text-[10px]">
                          HELD (CAPACITY)
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#C94A38]/12 text-[#C94A38] font-mono text-[10px]">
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
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 glass-frosted rounded-3xl p-5">
          <h3 className="font-editorial text-xl font-semibold mb-3 flex items-center gap-2 text-[#141414]">
            <TrendingUp className="w-4 h-4 text-[#D97A4A]" />
            Allocation vs Scope/Ad Cap (USD)
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(20,20,20,0.08)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#5A5650" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: "#5A5650" }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    background: "rgba(255,255,255,0.94)",
                    border: "none",
                    borderRadius: "12px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="allocated" name="Funded ($)" fill="#D97A4A" radius={[6, 6, 0, 0]} />
                <Bar dataKey="cap" name="Max Cap ($)" fill="#CFCAC2" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 glass-frosted rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-editorial text-xl font-semibold flex items-center gap-2 text-[#141414]">
              <Sliders className="w-4 h-4 text-[#D97A4A]" />
              Live MILP/LP What-If Simulator
            </h3>
            <button
              onClick={runSimulation}
              disabled={running}
              className="px-4 py-1.5 rounded-full bg-[#141414] text-[#FAF9F6] hover:bg-[#D97A4A] text-xs font-medium transition"
            >
              {running ? "Solving..." : "Re-solve Optimization"}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-4 text-xs">
            <label className="space-y-1.5">
              <span className="font-mono text-[11px] text-[#5A5650]">Scenario Budget: ${simBudget}</span>
              <input
                type="range"
                min={0}
                max={Math.max(400, plan.budget_usd * 2)}
                value={simBudget}
                onChange={(e) => setSimBudget(Number(e.target.value))}
                className="w-full accent-[#D97A4A]"
              />
            </label>
            <label className="space-y-1.5">
              <span className="font-mono text-[11px] text-[#5A5650]">
                Guardrail ({plan.intent.secondary_operator}): {simLimit}%
              </span>
              <input
                type="range"
                min={1}
                max={100}
                value={simLimit}
                onChange={(e) => setSimLimit(Number(e.target.value))}
                className="w-full accent-[#D97A4A]"
              />
            </label>
          </div>

          <div>
            <div className="font-mono text-[11px] text-[#5A5650] mb-1.5">Exclude Ad Variants:</div>
            <div className="flex flex-wrap gap-1.5">
              {uniqueAds.map((aid) => {
                const ex = excludedAds.includes(aid);
                return (
                  <button
                    key={aid}
                    onClick={() =>
                      setExcludedAds((prev) => (ex ? prev.filter((x) => x !== aid) : [...prev, aid]))
                    }
                    className={`px-2.5 py-1 rounded-full font-mono text-[11px] transition ${
                      ex
                        ? "bg-[#C94A38]/15 text-[#C94A38] font-semibold"
                        : "bg-white/75 text-[#141414] hover:bg-white"
                    }`}
                  >
                    {aid} {ex ? "✕" : ""}
                  </button>
                );
              })}
            </div>
          </div>

          {simResult && (
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#141414]/8 text-xs">
              <div className="rounded-2xl bg-white/70 p-3">
                <div className="font-mono text-[10px] text-[#5A5650] uppercase">Baseline</div>
                <div className="font-mono mt-1 text-[#141414]">
                  Unalloc: ${simResult.baseline.unallocated_budget_usd}
                </div>
                {simResult.baseline.allocations.map((a, i) => (
                  <div key={i} className="font-mono text-[11px] text-[#5A5650]">
                    {a.ad_variant_id} ({a.scope.scope_id}): ${a.allocation_usd}
                  </div>
                ))}
              </div>
              <div className="rounded-2xl bg-[#F9B98A]/25 p-3">
                <div className="font-mono text-[10px] text-[#D97A4A] uppercase font-semibold">
                  Simulated ({simResult.simulated.solver_method})
                </div>
                <div className="font-mono mt-1 text-[#141414]">
                  Unalloc: ${simResult.simulated.unallocated_budget_usd} · Orders:{" "}
                  {simResult.simulated.projected_outcomes}
                </div>
                {simResult.simulated.allocations.map((a, i) => (
                  <div key={i} className="font-mono text-[11px] text-[#141414]">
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

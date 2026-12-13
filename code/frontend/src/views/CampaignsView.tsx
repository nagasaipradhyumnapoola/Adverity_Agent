import React, { useEffect, useState } from "react";
import { Calendar, RefreshCw } from "lucide-react";
import { api } from "../api";
import { CampaignSummary, DecisionPlan } from "../types";

interface Props {
  campaigns: CampaignSummary[];
  selectedCaseId: string;
  plan: DecisionPlan | null;
  onSelectCase: (id: string) => void;
}

export const CampaignsView: React.FC<Props> = ({ campaigns, selectedCaseId, plan, onSelectCase }) => {
  const [activeCampId, setActiveCampId] = useState<string>(plan?.campaign_id || "campaign_03");
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [exploratoryDate, setExploratoryDate] = useState<string>("");
  const [exploratoryPlan, setExploratoryPlan] = useState<DecisionPlan | null>(null);
  const [runningExp, setRunningExp] = useState(false);

  useEffect(() => {
    if (plan?.campaign_id) {
      setActiveCampId(plan.campaign_id);
      setExploratoryDate(plan.as_of);
      setExploratoryPlan(null);
    }
  }, [plan?.campaign_id, plan?.as_of]);

  useEffect(() => {
    api.campaignDetail(activeCampId).then(setDetail).catch(() => {});
  }, [activeCampId]);

  const runCutoffExperiment = async () => {
    if (!selectedCaseId || !exploratoryDate) return;
    setRunningExp(true);
    try {
      const sim = await api.solveCase(selectedCaseId, { override_as_of: exploratoryDate });
      setExploratoryPlan(sim);
    } finally {
      setRunningExp(false);
    }
  };

  const brief = (detail?.brief as Record<string, string>) || {};
  const ads = (detail?.ads as Array<Record<string, string>>) || [];
  const campCases = (detail?.cases as Array<Record<string, unknown>>) || [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Campaign Selector */}
      <div className="lg:col-span-4 rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-950 p-4 max-h-[780px] overflow-y-auto space-y-2">
        <div className="font-condensed uppercase tracking-wider text-xs text-zinc-500 mb-2">
          30 Client Campaigns
        </div>
        {campaigns.map((c) => (
          <button
            key={c.campaign_id}
            onClick={() => setActiveCampId(c.campaign_id)}
            className={`w-full text-left rounded-lg border p-3 transition ${
              activeCampId === c.campaign_id
                ? "border-emerald-500 bg-emerald-500/8"
                : "border-paper-200 dark:border-obsidian-800 hover:border-zinc-400"
            }`}
          >
            <div className="flex justify-between font-mono text-[10.5px] text-zinc-500">
              <span>{c.campaign_id}</span>
              <span>{c.ad_count} ads ({c.peer_ad_count} peer)</span>
            </div>
            <div className="text-xs font-semibold mt-0.5">{c.title}</div>
          </button>
        ))}
      </div>

      {/* Campaign Brief, Variants & Exploratory Cutoff */}
      <div className="lg:col-span-8 space-y-4">
        <div className="rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-950 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-editorial text-lg font-bold">{brief.title || activeCampId}</h2>
            <span className="font-mono text-xs px-2 py-0.5 rounded bg-paper-200 dark:bg-obsidian-800">
              {brief.filename}
            </span>
          </div>
          <pre className="whitespace-pre-wrap text-xs text-zinc-700 dark:text-zinc-300 font-sans leading-relaxed bg-paper-50 dark:bg-obsidian-900 p-4 rounded-lg border border-paper-200 dark:border-obsidian-800">
            {brief.content}
          </pre>
        </div>

        {/* Exploratory Historical Cutoff Selector (Never mutates scored request) */}
        <div className="rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-950 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-editorial text-sm font-bold flex items-center gap-2">
                <Calendar className="w-4 h-4 text-emerald-600" />
                Exploratory Historical Cutoff Simulator
              </h3>
              <p className="text-xs text-zinc-500">
                Test how {selectedCaseId} changes if solved at a different cutoff date (official scored request remains untouched).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={exploratoryDate}
                onChange={(e) => setExploratoryDate(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-mono rounded-lg border border-paper-300 dark:border-obsidian-700 bg-paper-50 dark:bg-obsidian-900"
              />
              <button
                onClick={runCutoffExperiment}
                disabled={runningExp}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 text-white dark:bg-emerald-500 dark:text-obsidian-950 text-xs font-medium"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${runningExp ? "animate-spin" : ""}`} />
                Re-simulate
              </button>
            </div>
          </div>

          {exploratoryPlan && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/8 p-3 text-xs space-y-1">
              <div className="font-mono font-semibold">
                Simulated as_of={exploratoryPlan.as_of} • Unallocated=${exploratoryPlan.unallocated_budget_usd} • Allocations={JSON.stringify(exploratoryPlan.allocations)}
              </div>
              <div>{exploratoryPlan.rationale}</div>
            </div>
          )}
        </div>

        {/* Campaign Ads & Cases */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-950 p-4">
            <h3 className="font-condensed uppercase tracking-wider text-xs text-zinc-500 mb-2">
              Ad Variants ({ads.length})
            </h3>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {ads.map((a) => (
                <div key={a.ad_id} className="rounded-lg border border-paper-200 dark:border-obsidian-800 p-2.5 text-xs">
                  <div className="flex justify-between font-mono text-[10.5px]">
                    <span className="font-bold">{a.ad_id}</span>
                    <span className={a.ad_source === "peer" ? "text-amber-600" : "text-emerald-600"}>
                      {a.ad_source} ({a.brand})
                    </span>
                  </div>
                  <p className="text-zinc-600 dark:text-zinc-400 mt-1 line-clamp-2">{a.ad_copy || "(no copy)"}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-950 p-4">
            <h3 className="font-condensed uppercase tracking-wider text-xs text-zinc-500 mb-2">
              Campaign Requests ({campCases.length})
            </h3>
            <div className="space-y-1.5 max-h-64 overflow-y-auto">
              {campCases.map((cs) => (
                <button
                  key={String(cs.case_id)}
                  onClick={() => onSelectCase(String(cs.case_id))}
                  className="w-full text-left rounded-lg border border-paper-200 dark:border-obsidian-800 p-2 text-xs hover:border-emerald-500"
                >
                  <div className="flex justify-between font-mono text-[10.5px]">
                    <span className="font-semibold">{String(cs.case_id)}</span>
                    <span>
                      {String(cs.split)} • ${String(cs.budget_usd)} • {String(cs.as_of)}
                    </span>
                  </div>
                  <div className="text-zinc-500 truncate">{String(cs.question)}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

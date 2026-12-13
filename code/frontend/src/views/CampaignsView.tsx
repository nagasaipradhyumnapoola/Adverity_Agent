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
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-4 glass-frosted rounded-xl p-4 max-h-[790px] overflow-y-auto space-y-2">
        <div className="text-xs font-medium text-[#A3A3A3] px-2 pb-1">30 Client Campaigns</div>
        {campaigns.map((c) => (
          <button
            key={c.campaign_id}
            onClick={() => setActiveCampId(c.campaign_id)}
            className={`w-full text-left rounded-lg p-3.5 transition ${
              activeCampId === c.campaign_id ? "bg-[#FFFFFF]/20" : "bg-white/[0.04] hover:bg-white/[0.08]"
            }`}
          >
            <div className="flex justify-between text-[11px] text-[#A3A3A3] tabular-nums">
              <span className="font-semibold text-[#F5F5F5]">{c.campaign_id}</span>
              <span>
                {c.ad_count} ads ({c.peer_ad_count} peer)
              </span>
            </div>
            <div className="text-xs font-medium text-[#F5F5F5] mt-1">{c.title}</div>
          </button>
        ))}
      </div>

      <div className="lg:col-span-8 space-y-5">
        <div className="glass-frosted rounded-xl p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-editorial text-xl font-bold text-[#F5F5F5]">{brief.title || activeCampId}</h2>
            <span className="text-xs px-3 py-1 rounded-lg bg-white/[0.06] text-[#A3A3A3]">{brief.filename}</span>
          </div>
          <pre className="whitespace-pre-wrap text-xs text-[#F5F5F5]/85 leading-relaxed bg-white/[0.04] p-4 rounded-lg">
            {brief.content}
          </pre>
        </div>

        <div className="glass-frosted rounded-xl p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-editorial text-lg font-bold flex items-center gap-2 text-[#F5F5F5]">
                <Calendar className="w-4 h-4 text-[#FFFFFF]" />
                Exploratory Historical Cutoff Simulator
              </h3>
              <p className="text-xs text-[#A3A3A3]">
                Test how {selectedCaseId} behaves at an alternate cutoff date without mutating scored records.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={exploratoryDate}
                onChange={(e) => setExploratoryDate(e.target.value)}
                className="px-3 py-1.5 text-xs rounded-lg bg-[#161616] text-[#F5F5F5]"
              />
              <button
                onClick={runCutoffExperiment}
                disabled={runningExp}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#FFFFFF] text-[#0A0A0A] hover:bg-[#E5E5E5] text-xs font-semibold transition"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${runningExp ? "animate-spin" : ""}`} />
                Re-simulate
              </button>
            </div>
          </div>

          {exploratoryPlan && (
            <div className="rounded-lg bg-[#FFFFFF]/15 p-4 text-xs space-y-1 tabular-nums">
              <div className="font-semibold text-[#F5F5F5]">
                Simulated as_of={exploratoryPlan.as_of} · Unallocated=${exploratoryPlan.unallocated_budget_usd} ·
                Allocations={JSON.stringify(exploratoryPlan.allocations)}
              </div>
              <div className="text-[#A3A3A3]">{exploratoryPlan.rationale}</div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="glass-frosted rounded-xl p-5">
            <h3 className="text-xs font-medium text-[#A3A3A3] mb-3">Ad Variants ({ads.length})</h3>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {ads.map((a) => (
                <div key={a.ad_id} className="rounded-lg bg-white/[0.04] p-3 text-xs">
                  <div className="flex justify-between text-[11px]">
                    <span className="font-semibold text-[#F5F5F5]">{a.ad_id}</span>
                    <span className={a.ad_source === "peer" ? "text-[#FFFFFF]" : "text-[#E5E5E5]"}>
                      {a.ad_source} ({a.brand})
                    </span>
                  </div>
                  <p className="text-[#A3A3A3] mt-1 line-clamp-2">{a.ad_copy || "(no copy)"}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-frosted rounded-xl p-5">
            <h3 className="text-xs font-medium text-[#A3A3A3] mb-3">Campaign Requests ({campCases.length})</h3>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {campCases.map((cs) => (
                <button
                  key={String(cs.case_id)}
                  onClick={() => onSelectCase(String(cs.case_id))}
                  className="w-full text-left rounded-lg bg-white/[0.04] hover:bg-white/[0.08] p-3 text-xs transition tabular-nums"
                >
                  <div className="flex justify-between text-[11px]">
                    <span className="font-semibold text-[#F5F5F5]">{String(cs.case_id)}</span>
                    <span className="text-[#A3A3A3]">
                      {String(cs.split)} · ${String(cs.budget_usd)} · {String(cs.as_of)}
                    </span>
                  </div>
                  <div className="text-[#A3A3A3] truncate mt-0.5">{String(cs.question)}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

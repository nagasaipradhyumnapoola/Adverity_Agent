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
      <div className="lg:col-span-4 glass-frosted rounded-3xl p-4 max-h-[790px] overflow-y-auto space-y-2">
        <div className="font-mono uppercase tracking-wider text-[11px] text-[#5A5650] px-2 pb-1">
          30 Client Campaigns
        </div>
        {campaigns.map((c) => (
          <button
            key={c.campaign_id}
            onClick={() => setActiveCampId(c.campaign_id)}
            className={`w-full text-left rounded-2xl p-3.5 transition ${
              activeCampId === c.campaign_id
                ? "bg-[#F9B98A]/30"
                : "bg-white/55 hover:bg-white/85"
            }`}
          >
            <div className="flex justify-between font-mono text-[10.5px] text-[#5A5650]">
              <span className="font-semibold text-[#141414]">{c.campaign_id}</span>
              <span>
                {c.ad_count} ads ({c.peer_ad_count} peer)
              </span>
            </div>
            <div className="text-xs font-medium text-[#141414] mt-1">{c.title}</div>
          </button>
        ))}
      </div>

      <div className="lg:col-span-8 space-y-5">
        <div className="glass-frosted rounded-3xl p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-editorial text-2xl font-semibold text-[#141414]">
              {brief.title || activeCampId}
            </h2>
            <span className="font-mono text-xs px-3 py-1 rounded-full bg-white/80 text-[#5A5650]">
              {brief.filename}
            </span>
          </div>
          <pre className="whitespace-pre-wrap text-xs text-[#141414]/85 font-sans leading-relaxed bg-white/65 p-4 rounded-2xl">
            {brief.content}
          </pre>
        </div>

        <div className="glass-frosted rounded-3xl p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-editorial text-xl font-semibold flex items-center gap-2 text-[#141414]">
                <Calendar className="w-4 h-4 text-[#D97A4A]" />
                Exploratory Historical Cutoff Simulator
              </h3>
              <p className="text-xs text-[#5A5650]">
                Test how {selectedCaseId} behaves at an earlier or later cutoff without mutating scored records.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={exploratoryDate}
                onChange={(e) => setExploratoryDate(e.target.value)}
                className="px-3 py-1.5 text-xs font-mono rounded-full bg-white/80 text-[#141414]"
              />
              <button
                onClick={runCutoffExperiment}
                disabled={runningExp}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#141414] text-[#FAF9F6] hover:bg-[#D97A4A] text-xs font-medium transition"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${runningExp ? "animate-spin" : ""}`} />
                Re-simulate
              </button>
            </div>
          </div>

          {exploratoryPlan && (
            <div className="rounded-2xl bg-[#F9B98A]/25 p-4 text-xs space-y-1">
              <div className="font-mono font-semibold text-[#141414]">
                Simulated as_of={exploratoryPlan.as_of} · Unallocated=${exploratoryPlan.unallocated_budget_usd} ·
                Allocations={JSON.stringify(exploratoryPlan.allocations)}
              </div>
              <div className="text-[#5A5650]">{exploratoryPlan.rationale}</div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="glass-frosted rounded-3xl p-5">
            <h3 className="font-mono uppercase tracking-wider text-[11px] text-[#5A5650] mb-3">
              Ad Variants ({ads.length})
            </h3>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {ads.map((a) => (
                <div key={a.ad_id} className="rounded-2xl bg-white/65 p-3 text-xs">
                  <div className="flex justify-between font-mono text-[10.5px]">
                    <span className="font-semibold text-[#141414]">{a.ad_id}</span>
                    <span className={a.ad_source === "peer" ? "text-[#D97A4A]" : "text-[#3D6B5E]"}>
                      {a.ad_source} ({a.brand})
                    </span>
                  </div>
                  <p className="text-[#5A5650] mt-1 line-clamp-2">{a.ad_copy || "(no copy)"}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-frosted rounded-3xl p-5">
            <h3 className="font-mono uppercase tracking-wider text-[11px] text-[#5A5650] mb-3">
              Campaign Requests ({campCases.length})
            </h3>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {campCases.map((cs) => (
                <button
                  key={String(cs.case_id)}
                  onClick={() => onSelectCase(String(cs.case_id))}
                  className="w-full text-left rounded-2xl bg-white/65 hover:bg-white p-3 text-xs transition"
                >
                  <div className="flex justify-between font-mono text-[10.5px]">
                    <span className="font-semibold text-[#141414]">{String(cs.case_id)}</span>
                    <span className="text-[#5A5650]">
                      {String(cs.split)} · ${String(cs.budget_usd)} · {String(cs.as_of)}
                    </span>
                  </div>
                  <div className="text-[#5A5650] truncate mt-0.5">{String(cs.question)}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

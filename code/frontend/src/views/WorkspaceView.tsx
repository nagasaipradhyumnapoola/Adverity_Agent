import React, { useMemo, useState } from "react";
import { CheckCircle2, Search, Send, ShieldCheck } from "lucide-react";
import { api } from "../api";
import { CampaignSummary, CaseSummary, DecisionPlan } from "../types";
import { BudgetView } from "./BudgetView";
import { CreativeView } from "./CreativeView";
import { EvidenceView } from "./EvidenceView";
import { ExperimentsView } from "./ExperimentsView";

interface Props {
  campaigns: CampaignSummary[];
  cases: CaseSummary[];
  selectedCaseId: string;
  onSelectCase: (id: string) => void;
  plan: DecisionPlan | null;
  loading: boolean;
}

const PRESETS = [
  "Why was the cheapest ad rejected?",
  "What prevents spending the full budget?",
  "How would a $300 budget change the plan?",
];

export const WorkspaceView: React.FC<Props> = ({
  campaigns,
  cases,
  selectedCaseId,
  onSelectCase,
  plan,
  loading,
}) => {
  const [splitFilter, setSplitFilter] = useState<"all" | "sample" | "scored">("sample");
  const [campaignFilter, setCampaignFilter] = useState("");
  const [search, setSearch] = useState("");
  const [prompt, setPrompt] = useState("");
  const [asking, setAsking] = useState(false);
  const [messages, setMessages] = useState<Array<{ role: "user" | "agent"; text: string }>>([]);
  const [centerTab, setCenterTab] = useState<"decision" | "budget" | "creative" | "experiments" | "evidence">("decision");
  const [activeSourceId, setActiveSourceId] = useState<string | null>(null);

  const filteredCases = useMemo(() => {
    return cases.filter((c) => {
      if (splitFilter !== "all" && c.split !== splitFilter) return false;
      if (campaignFilter && c.campaign_id !== campaignFilter) return false;
      if (search) {
        const s = search.toLowerCase();
        return (
          c.case_id.toLowerCase().includes(s) ||
          c.campaign_id.toLowerCase().includes(s) ||
          c.question.toLowerCase().includes(s)
        );
      }
      return true;
    });
  }, [cases, splitFilter, campaignFilter, search]);

  const currentReq = useMemo(
    () => cases.find((c) => c.case_id === selectedCaseId),
    [cases, selectedCaseId]
  );

  const handleAsk = async (qText?: string) => {
    const q = (qText ?? prompt).trim();
    if (!q || !selectedCaseId) return;
    setMessages((m) => [...m, { role: "user", text: q }]);
    if (!qText) setPrompt("");
    setAsking(true);
    try {
      const res = await api.agentQuery(selectedCaseId, q);
      setMessages((m) => [...m, { role: "agent", text: res.answer }]);
    } catch (err) {
      setMessages((m) => [...m, { role: "agent", text: `Error: ${String(err)}` }]);
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* MAIN LEFT/CENTER WORKSPACE */}
      <div className="lg:col-span-8 space-y-5">
        {/* Clean Prompt Header */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#111319] p-5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-mono text-xs">
              <span className="font-bold">{selectedCaseId}</span>
              <span className="text-zinc-400">•</span>
              <span className="text-zinc-500">{currentReq?.campaign_id}</span>
              <span className="text-zinc-400">•</span>
              <span className="text-zinc-500">as_of {currentReq?.as_of}</span>
              <span className="text-zinc-400">•</span>
              <span className="text-zinc-500">${currentReq?.budget_usd}</span>
            </div>
            {plan && (
              <span className="inline-flex items-center gap-1 font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-[#E5B36A]/12 text-[#F0C98D]">
                <ShieldCheck className="w-3 h-3" /> {plan.verification_verdict} ({plan.verification_checks.filter((c) => c.passed).length}/{plan.verification_checks.length})
              </span>
            )}
          </div>
          <p className="text-sm text-zinc-800 dark:text-zinc-200 leading-relaxed">
            {currentReq?.question}
          </p>
        </div>

        {/* Clean Single Pill Bar for All Deep Tools */}
        <div className="flex items-center gap-1 p-1 rounded-full bg-paper-200/80 dark:bg-obsidian-900 border border-white/[0.08] w-fit overflow-x-auto max-w-full">
          {(
            [
              { id: "decision", label: "Decision & Q&A" },
              { id: "budget", label: "Budget What-If" },
              { id: "creative", label: "Creative & Video" },
              { id: "experiments", label: "Experiments" },
              { id: "evidence", label: "Evidence" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setCenterTab(t.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition ${
                centerTab === t.id
                  ? "bg-white dark:bg-obsidian-800 text-zinc-900 dark:text-white shadow-sm"
                  : "text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="rounded-2xl border border-white/[0.08] bg-[#111319] p-8 text-center text-xs font-mono text-zinc-500">
            Solving {selectedCaseId}...
          </div>
        ) : (
          <>
            {centerTab === "decision" && plan && (
              <div className="rounded-2xl border border-white/[0.08] bg-[#111319] p-5 space-y-5">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h2 className="font-editorial text-base font-bold">Recommended Plan</h2>
                    <span className="font-mono text-xs text-zinc-500">
                      Unallocated: ${plan.unallocated_budget_usd}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed bg-[#0D0F14] p-3.5 rounded-xl border border-white/[0.06]">
                    {plan.rationale}
                  </p>
                </div>

                {plan.allocations.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {plan.allocations.map((a, i) => (
                      <div
                        key={i}
                        className="rounded-xl border border-white/[0.08] px-4 py-3 flex items-center justify-between"
                      >
                        <div className="font-mono text-xs">
                          <div className="font-bold">{a.ad_variant_id}</div>
                          <div className="text-zinc-500">{a.scope.scope_id}</div>
                        </div>
                        <div className="font-editorial text-lg font-bold text-[#E5B36A]">
                          ${a.allocation_usd}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="font-mono text-[10.5px] uppercase text-zinc-400">Root-Cause Checks</div>
                  {plan.funnel_diagnoses.map((fd, i) => (
                    <div key={i} className="text-xs flex items-start gap-2 py-1">
                      <CheckCircle2
                        className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                          fd.bottleneck_stage === "none_cleared" ? "text-[#E5B36A]" : "text-amber-500"
                        }`}
                      />
                      <div>
                        <span className="font-mono font-semibold">{fd.ad_variant_id}</span>{" "}
                        <span className="text-zinc-400 font-mono">({fd.scope_id})</span> —{" "}
                        <span className="text-zinc-600 dark:text-zinc-400">{fd.root_cause}</span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-white/[0.06] space-y-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    {PRESETS.map((pq) => (
                      <button
                        key={pq}
                        onClick={() => handleAsk(pq)}
                        className="text-[11px] px-3 py-1 rounded-full border border-white/[0.1] hover:border-zinc-500 transition"
                      >
                        {pq}
                      </button>
                    ))}
                  </div>

                  {messages.map((m, idx) => (
                    <div
                      key={idx}
                      className={`rounded-xl p-3 text-xs whitespace-pre-wrap ${
                        m.role === "user"
                          ? "bg-zinc-900 text-white dark:bg-obsidian-800 ml-10"
                          : "bg-[#0D0F14] border border-white/[0.06] mr-6"
                      }`}
                    >
                      {m.text}
                    </div>
                  ))}

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleAsk();
                    }}
                    className="flex gap-2"
                  >
                    <input
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                      placeholder="Ask a follow-up question..."
                      className="flex-1 px-4 py-2 text-xs rounded-full border border-white/[0.1] bg-[#0D0F14] focus:outline-none focus:border-[#E5B36A]"
                    />
                    <button
                      type="submit"
                      disabled={asking}
                      className="px-4 py-2 rounded-full bg-zinc-900 text-white dark:bg-white dark:text-[#090A0D] text-xs font-medium inline-flex items-center gap-1.5"
                    >
                      <Send className="w-3 h-3" /> {asking ? "..." : "Ask"}
                    </button>
                  </form>
                </div>
              </div>
            )}

            {centerTab === "budget" && <BudgetView plan={plan} />}
            {centerTab === "creative" && <CreativeView plan={plan} />}
            {centerTab === "experiments" && <ExperimentsView plan={plan} />}
            {centerTab === "evidence" && (
              <EvidenceView
                plan={plan}
                activeSourceId={activeSourceId}
                onSelectSourceId={setActiveSourceId}
              />
            )}
          </>
        )}
      </div>

      {/* CLEAN RIGHT BAR: CASE QUEUE */}
      <aside className="lg:col-span-4 rounded-2xl border border-white/[0.08] bg-[#111319] flex flex-col max-h-[760px] overflow-hidden">
        <div className="p-3.5 border-b border-white/[0.06] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase text-zinc-500">Cases</span>
            <div className="flex rounded-full border border-white/[0.1] overflow-hidden text-[10px] font-mono">
              {(["sample", "scored", "all"] as const).map((sp) => (
                <button
                  key={sp}
                  onClick={() => setSplitFilter(sp)}
                  className={`px-2.5 py-0.5 uppercase ${
                    splitFilter === sp
                      ? "bg-zinc-900 text-white dark:bg-white dark:text-[#090A0D]"
                      : "text-zinc-500"
                  }`}
                >
                  {sp}
                </button>
              ))}
            </div>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-zinc-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search case or campaign..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-full border border-white/[0.1] bg-[#0D0F14]"
            />
          </div>

          <select
            value={campaignFilter}
            onChange={(e) => setCampaignFilter(e.target.value)}
            className="w-full px-3 py-1.5 text-xs rounded-full border border-white/[0.1] bg-[#0D0F14]"
          >
            <option value="">All 30 campaigns</option>
            {campaigns.map((c) => (
              <option key={c.campaign_id} value={c.campaign_id}>
                {c.campaign_id} — {c.title.split("·")[0].trim()}
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-paper-200/70 dark:divide-obsidian-800">
          {filteredCases.slice(0, 150).map((c) => {
            const active = c.case_id === selectedCaseId;
            return (
              <button
                key={c.case_id}
                onClick={() => {
                  setMessages([]);
                  onSelectCase(c.case_id);
                }}
                className={`w-full text-left px-4 py-3 transition ${
                  active
                    ? "bg-[#E5B36A]/10 border-r-2 border-[#E5B36A]"
                    : "hover:bg-paper-50 dark:hover:bg-obsidian-950"
                }`}
              >
                <div className="flex items-center justify-between font-mono text-[10.5px] mb-1">
                  <span className="font-semibold">{c.case_id}</span>
                  <span className="text-zinc-500">
                    {c.campaign_id} • ${c.budget_usd}
                  </span>
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 line-clamp-2">{c.question}</p>
              </button>
            );
          })}
        </div>
      </aside>
    </div>
  );
};

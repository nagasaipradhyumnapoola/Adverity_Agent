import React, { useMemo, useState } from "react";
import { CheckCircle2, Search, Send, ShieldCheck, XCircle } from "lucide-react";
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
  const [centerTab, setCenterTab] = useState<
    "decision" | "budget" | "creative" | "experiments" | "evidence"
  >("decision");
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
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* MAIN CENTER INTELLIGENCE WORKSPACE */}
      <div className="lg:col-span-8 space-y-5">
        {/* Request Contract Card */}
        <div className="glass-frosted rounded-3xl p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2.5 font-mono text-xs text-[#5A5650]">
              <span className="font-semibold text-[#141414]">{selectedCaseId}</span>
              <span className="text-[#D97A4A]">·</span>
              <span>{currentReq?.campaign_id}</span>
              <span className="text-[#D97A4A]">·</span>
              <span>as_of {currentReq?.as_of}</span>
              <span className="text-[#D97A4A]">·</span>
              <span className="font-semibold text-[#141414]">${currentReq?.budget_usd}</span>
            </div>
            {plan && (
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-[#3D6B5E]">
                <ShieldCheck className="w-3.5 h-3.5" />
                {plan.verification_verdict} ({plan.verification_checks.filter((c) => c.passed).length}/
                {plan.verification_checks.length})
              </span>
            )}
          </div>

          <p className="text-sm sm:text-[15px] text-[#141414] leading-relaxed">
            {currentReq?.question}
          </p>
        </div>

        {/* Clean Borderless Tool Switcher */}
        <div className="inline-flex p-1 rounded-full glass-frosted overflow-x-auto max-w-full">
          {(
            [
              { id: "decision", label: "Decision & Root Cause" },
              { id: "budget", label: "Budget What-If" },
              { id: "creative", label: "Creative & Video" },
              { id: "experiments", label: "Experiments" },
              { id: "evidence", label: "Evidence Provenance" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setCenterTab(t.id)}
              className={`px-4 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition ${
                centerTab === t.id
                  ? "bg-[#141414] text-[#FAF9F6] shadow-sm"
                  : "text-[#5A5650] hover:text-[#141414]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="glass-frosted rounded-3xl p-10 text-center text-xs font-mono text-[#5A5650]">
            Reconstructing {selectedCaseId} at cutoff {currentReq?.as_of}...
          </div>
        ) : (
          <>
            {centerTab === "decision" && plan && (
              <div className="glass-frosted rounded-3xl p-6 space-y-6">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h2 className="font-editorial text-2xl font-semibold text-[#141414]">
                      Recommended Capital Plan
                    </h2>
                    <span className="font-mono text-xs text-[#D97A4A] font-medium">
                      Unallocated Reserve: ${plan.unallocated_budget_usd}
                    </span>
                  </div>
                  <p className="text-sm text-[#141414]/85 leading-relaxed rounded-2xl bg-white/65 p-4">
                    {plan.rationale}
                  </p>
                </div>

                {plan.allocations.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {plan.allocations.map((a, i) => (
                      <div
                        key={i}
                        className="rounded-2xl bg-white/75 px-4 py-3.5 flex items-center justify-between shadow-sm"
                      >
                        <div className="font-mono text-xs">
                          <div className="font-semibold text-[#141414]">{a.ad_variant_id}</div>
                          <div className="text-[#5A5650]">{a.scope.scope_id}</div>
                        </div>
                        <div className="font-editorial text-2xl font-semibold text-[#D97A4A]">
                          ${a.allocation_usd}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Funnel & Root-Cause Forensic Table */}
                <div className="space-y-2.5">
                  <div className="font-mono text-[10.5px] uppercase tracking-wider text-[#5A5650]">
                    Funnel &amp; Root-Cause Forensics ({plan.funnel_diagnoses.length} paths)
                  </div>
                  <div className="space-y-2">
                    {plan.funnel_diagnoses.map((fd, i) => (
                      <div
                        key={i}
                        className="rounded-2xl bg-white/55 px-4 py-3 text-xs flex items-start gap-2.5"
                      >
                        <CheckCircle2
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            fd.bottleneck_stage === "none_cleared"
                              ? "text-[#3D6B5E]"
                              : "text-[#D97A4A]"
                          }`}
                        />
                        <div className="space-y-0.5">
                          <div>
                            <span className="font-mono font-semibold text-[#141414]">
                              {fd.ad_variant_id}
                            </span>{" "}
                            <span className="text-[#5A5650] font-mono">({fd.scope_id})</span> —{" "}
                            <span className="text-[#141414]/80">{fd.root_cause}</span>
                          </div>
                          <div className="font-mono text-[10.5px] text-[#5A5650]">
                            Stage: {fd.bottleneck_stage} · {fd.classification}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Independent Verification Checks */}
                <div className="space-y-2">
                  <div className="font-mono text-[10.5px] uppercase tracking-wider text-[#5A5650]">
                    Independent Verifier Audit
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {plan.verification_checks.map((chk, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl bg-white/55 px-3 py-2 flex items-center justify-between text-[11px] font-mono"
                      >
                        <span className="truncate pr-2 text-[#141414]">{chk.check_name}</span>
                        {chk.passed ? (
                          <span className="inline-flex items-center gap-1 text-[#3D6B5E] shrink-0 font-semibold">
                            <CheckCircle2 className="w-3 h-3" /> PASS
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#C94A38] shrink-0 font-semibold">
                            <XCircle className="w-3 h-3" /> FAIL
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Live Tool-Calling Agent Q&A */}
                <div className="pt-4 border-t border-[#141414]/8 space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    {PRESETS.map((pq) => (
                      <button
                        key={pq}
                        onClick={() => handleAsk(pq)}
                        className="text-[11px] px-3.5 py-1.5 rounded-full bg-white/75 text-[#5A5650] hover:text-[#141414] hover:bg-white transition"
                      >
                        {pq}
                      </button>
                    ))}
                  </div>

                  {messages.map((m, idx) => (
                    <div
                      key={idx}
                      className={`rounded-2xl p-3.5 text-xs whitespace-pre-wrap leading-relaxed ${
                        m.role === "user"
                          ? "bg-[#141414] text-[#FAF9F6] ml-10"
                          : "bg-white/80 text-[#141414] mr-6"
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
                      placeholder="Ask the deterministic agent about cutoffs, guardrails, or simulations..."
                      className="flex-1 px-4 py-2.5 text-xs rounded-full bg-white/80 text-[#141414] placeholder:text-[#5A5650]/70 focus:outline-none focus:ring-2 focus:ring-[#D97A4A]/40"
                    />
                    <button
                      type="submit"
                      disabled={asking}
                      className="px-5 py-2.5 rounded-full bg-[#141414] text-[#FAF9F6] hover:bg-[#D97A4A] text-xs font-medium inline-flex items-center gap-1.5 transition"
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

      {/* RIGHT PANEL: CASE QUEUE */}
      <aside className="lg:col-span-4 glass-frosted rounded-3xl flex flex-col max-h-[790px] overflow-hidden">
        <div className="p-4 border-b border-[#141414]/8 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#5A5650]">
              Requests ({filteredCases.length})
            </span>
            <div className="flex rounded-full bg-white/75 p-0.5 text-[10px] font-mono">
              {(["sample", "scored", "all"] as const).map((sp) => (
                <button
                  key={sp}
                  onClick={() => setSplitFilter(sp)}
                  className={`px-2.5 py-0.5 rounded-full uppercase transition ${
                    splitFilter === sp ? "bg-[#141414] text-[#FAF9F6]" : "text-[#5A5650]"
                  }`}
                >
                  {sp}
                </button>
              ))}
            </div>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-[#5A5650]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search case, campaign, metric..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-full bg-white/80 text-[#141414] focus:outline-none focus:ring-2 focus:ring-[#D97A4A]/35"
            />
          </div>

          <select
            value={campaignFilter}
            onChange={(e) => setCampaignFilter(e.target.value)}
            className="w-full px-3 py-1.5 text-xs rounded-full bg-white/80 text-[#141414] focus:outline-none"
          >
            <option value="">All 30 campaigns</option>
            {campaigns.map((c) => (
              <option key={c.campaign_id} value={c.campaign_id}>
                {c.campaign_id} — {c.title.split("·")[0].trim()}
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#141414]/6">
          {filteredCases.slice(0, 150).map((c) => {
            const active = c.case_id === selectedCaseId;
            return (
              <button
                key={c.case_id}
                onClick={() => {
                  setMessages([]);
                  onSelectCase(c.case_id);
                }}
                className={`w-full text-left px-4 py-3.5 transition ${
                  active ? "bg-[#F9B98A]/25" : "hover:bg-white/50"
                }`}
              >
                <div className="flex items-center justify-between font-mono text-[10.5px] mb-1">
                  <span className={`font-semibold ${active ? "text-[#D97A4A]" : "text-[#141414]"}`}>
                    {c.case_id}
                  </span>
                  <span className="text-[#5A5650]">
                    {c.campaign_id} · ${c.budget_usd}
                  </span>
                </div>
                <p className="text-xs text-[#5A5650] line-clamp-2">{c.question}</p>
              </button>
            );
          })}
        </div>
      </aside>
    </div>
  );
};

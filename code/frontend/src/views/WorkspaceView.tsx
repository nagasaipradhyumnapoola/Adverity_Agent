import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronRight,
  Search,
  Send,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { api } from "../api";
import { ArchitectureFlowchart } from "../components/ArchitectureFlowchart";
import { CampaignSummary, CaseSummary, DecisionPlan } from "../types";

interface Props {
  campaigns: CampaignSummary[];
  cases: CaseSummary[];
  selectedCaseId: string;
  onSelectCase: (id: string) => void;
  plan: DecisionPlan | null;
  loading: boolean;
  onOpenEvidence: (sourceId: string) => void;
}

const PRESET_QUESTIONS = [
  "Why was the cheapest advertisement rejected?",
  "What is preventing us from spending the entire budget?",
  "How would a budget of $300 change the plan?",
  "What should we change in the creative or video?",
  "Is the A/B experiment reliable?",
];

export const WorkspaceView: React.FC<Props> = ({
  campaigns,
  cases,
  selectedCaseId,
  onSelectCase,
  plan,
  loading,
  onOpenEvidence,
}) => {
  const [splitFilter, setSplitFilter] = useState<"all" | "sample" | "scored">("sample");
  const [campaignFilter, setCampaignFilter] = useState<string>("");
  const [search, setSearch] = useState("");
  const [prompt, setPrompt] = useState("");
  const [asking, setAsking] = useState(false);
  const [messages, setMessages] = useState<Array<{ role: "user" | "agent"; text: string; tools?: string[] }>>([]);
  const [showFlow, setShowFlow] = useState(true);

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
      setMessages((m) => [...m, { role: "agent", text: res.answer, tools: res.tools_invoked }]);
    } catch (err) {
      setMessages((m) => [...m, { role: "agent", text: `Error: ${String(err)}` }]);
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      {/* LEFT PANEL: Request & Campaign Selector */}
      <div className="xl:col-span-3 rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-950 flex flex-col max-h-[820px]">
        <div className="p-3 border-b border-paper-300 dark:border-obsidian-700 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-condensed uppercase tracking-wider text-xs text-zinc-500">
              Decision Queue
            </span>
            <div className="flex rounded-md border border-paper-300 dark:border-obsidian-700 overflow-hidden text-[10px] font-mono">
              {(["sample", "scored", "all"] as const).map((sp) => (
                <button
                  key={sp}
                  onClick={() => setSplitFilter(sp)}
                  className={`px-2 py-0.5 uppercase ${
                    splitFilter === sp
                      ? "bg-zinc-900 text-white dark:bg-emerald-500 dark:text-obsidian-950"
                      : "text-zinc-500 hover:bg-paper-100 dark:hover:bg-obsidian-800"
                  }`}
                >
                  {sp}
                </button>
              ))}
            </div>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-zinc-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search case_id or prompt..."
              className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-paper-300 dark:border-obsidian-700 bg-paper-50 dark:bg-obsidian-900 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <select
            value={campaignFilter}
            onChange={(e) => setCampaignFilter(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-paper-300 dark:border-obsidian-700 bg-paper-50 dark:bg-obsidian-900"
          >
            <option value="">All 30 campaigns</option>
            {campaigns.map((c) => (
              <option key={c.campaign_id} value={c.campaign_id}>
                {c.campaign_id} — {c.title.split("·")[0].trim()}
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-paper-200 dark:divide-obsidian-800">
          {filteredCases.slice(0, 120).map((c) => {
            const active = c.case_id === selectedCaseId;
            return (
              <button
                key={c.case_id}
                onClick={() => {
                  setMessages([]);
                  onSelectCase(c.case_id);
                }}
                className={`w-full text-left p-3 transition ${
                  active
                    ? "bg-emerald-500/10 border-l-2 border-emerald-500"
                    : "hover:bg-paper-50 dark:hover:bg-obsidian-900"
                }`}
              >
                <div className="flex items-center justify-between font-mono text-[10.5px] mb-1">
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">{c.case_id}</span>
                  <span className="text-zinc-500">
                    {c.campaign_id} • ${c.budget_usd}
                  </span>
                </div>
                <p className="text-[11.5px] text-zinc-600 dark:text-zinc-400 line-clamp-2">
                  {c.question}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* CENTER PANEL: AI Investigation, Flow & Conversation */}
      <div className="xl:col-span-6 space-y-4">
        {/* Request Card */}
        <div className="rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-950 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-zinc-900 text-white dark:bg-white dark:text-obsidian-950">
                {selectedCaseId}
              </span>
              <span className="font-mono text-xs text-zinc-500">
                as_of={currentReq?.as_of} • deadline={currentReq?.decision_deadline}
              </span>
            </div>
            <button
              onClick={() => setShowFlow((v) => !v)}
              className="text-[11px] font-mono px-2.5 py-1 rounded border border-paper-300 dark:border-obsidian-700 hover:bg-paper-100 dark:hover:bg-obsidian-800"
            >
              {showFlow ? "Hide Tool Flow" : "Show Tool Flow"}
            </button>
          </div>
          <p className="text-sm text-zinc-800 dark:text-zinc-200 leading-relaxed font-medium">
            {currentReq?.question}
          </p>
        </div>

        {/* Live End-to-End Flowchart */}
        {showFlow && (
          <ArchitectureFlowchart
            trace={plan?.trace}
            caseId={plan?.case_id}
            verdict={plan?.verification_verdict}
            compact
          />
        )}

        {/* Decision & Root Cause Findings */}
        {loading ? (
          <div className="rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-950 p-6 text-center text-xs font-mono text-zinc-500">
            Running Adverity Agent orchestrator &amp; independent verifier...
          </div>
        ) : (
          plan && (
            <div className="rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-950 p-4 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bot className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <h3 className="font-editorial text-sm font-bold">Verified Decision Plan</h3>
                </div>
                <span className="font-mono text-xs text-zinc-500">
                  Unallocated: ${plan.unallocated_budget_usd}
                </span>
              </div>

              <div className="rounded-lg bg-emerald-500/8 border border-emerald-500/25 p-3 text-xs leading-relaxed text-zinc-800 dark:text-zinc-200">
                {plan.rationale}
              </div>

              {/* Funded Allocations */}
              <div>
                <div className="font-condensed uppercase tracking-wider text-[11px] text-zinc-500 mb-2">
                  Recommended Capital Allocations ({plan.allocations.length})
                </div>
                {plan.allocations.length === 0 ? (
                  <div className="text-xs font-mono text-amber-600 dark:text-amber-400">
                    No eligible placements funded — $0 allocated (${plan.unallocated_budget_usd} held).
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {plan.allocations.map((a, i) => (
                      <div
                        key={i}
                        className="rounded-lg border border-paper-300 dark:border-obsidian-700 bg-paper-50 dark:bg-obsidian-900 p-2.5 flex items-center justify-between"
                      >
                        <div>
                          <div className="font-mono text-xs font-bold">{a.ad_variant_id}</div>
                          <div className="font-mono text-[11px] text-zinc-500">{a.scope.scope_id}</div>
                        </div>
                        <div className="font-cooper text-lg font-bold text-emerald-700 dark:text-emerald-400">
                          ${a.allocation_usd}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Root-Cause Diagnoses */}
              <div>
                <div className="font-condensed uppercase tracking-wider text-[11px] text-zinc-500 mb-2">
                  Root-Cause Funnel Diagnoses
                </div>
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {plan.funnel_diagnoses.map((fd, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-paper-200 dark:border-obsidian-800 p-2 text-xs flex items-start gap-2"
                    >
                      {fd.bottleneck_stage === "none_cleared" ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <div className="font-mono text-[11px] font-semibold">
                          {fd.ad_variant_id} / {fd.scope_id} •{" "}
                          <span className="text-zinc-500">{fd.bottleneck_stage}</span>
                        </div>
                        <div className="text-zinc-600 dark:text-zinc-400">{fd.root_cause}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Interactive Follow-Up Q&A */}
              <div className="pt-2 border-t border-paper-300 dark:border-obsidian-700 space-y-2.5">
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_QUESTIONS.map((pq) => (
                    <button
                      key={pq}
                      onClick={() => handleAsk(pq)}
                      className="text-[11px] px-2.5 py-1 rounded-full border border-paper-300 dark:border-obsidian-700 bg-paper-50 dark:bg-obsidian-900 hover:border-emerald-500 transition"
                    >
                      {pq}
                    </button>
                  ))}
                </div>

                {messages.length > 0 && (
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {messages.map((m, idx) => (
                      <div
                        key={idx}
                        className={`rounded-lg p-2.5 text-xs ${
                          m.role === "user"
                            ? "bg-zinc-900 text-white dark:bg-obsidian-800 ml-8"
                            : "bg-paper-100 dark:bg-obsidian-900 border border-paper-300 dark:border-obsidian-700 mr-4"
                        }`}
                      >
                        <div className="whitespace-pre-wrap">{m.text}</div>
                        {m.tools && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {m.tools.map((t) => (
                              <span
                                key={t}
                                className="inline-flex items-center gap-1 font-mono text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              >
                                <Wrench className="w-2.5 h-2.5" /> {t}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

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
                    placeholder="Ask Adverity Agent about this case (invokes real backend tools)..."
                    className="flex-1 px-3 py-2 text-xs rounded-lg border border-paper-300 dark:border-obsidian-700 bg-paper-50 dark:bg-obsidian-900 focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="submit"
                    disabled={asking}
                    className="px-3 py-2 rounded-lg bg-zinc-900 text-white dark:bg-emerald-500 dark:text-obsidian-950 text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {asking ? "Running..." : "Ask"}
                  </button>
                </form>
              </div>
            </div>
          )
        )}
      </div>

      {/* RIGHT PANEL: Verification, Constraints, and Clickable Evidence */}
      <div className="xl:col-span-3 space-y-4">
        {plan && (
          <>
            <div className="rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-950 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-condensed uppercase tracking-wider text-xs text-zinc-500">
                  Independent Verification
                </span>
                <span
                  className={`font-mono text-xs px-2 py-0.5 rounded font-bold ${
                    plan.verification_verdict === "PASS"
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "bg-red-500/15 text-red-700 dark:text-red-300"
                  }`}
                >
                  {plan.verification_verdict}
                </span>
              </div>
              <div className="space-y-1.5">
                {plan.verification_checks.map((chk) => (
                  <div key={chk.check_name} className="text-[11.5px] flex items-start gap-2">
                    <ShieldCheck
                      className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                        chk.passed ? "text-emerald-500" : "text-red-500"
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="font-mono text-[10.5px] font-semibold break-all">{chk.check_name}</div>
                      <div className="text-zinc-500 text-[11px] break-words">{chk.detail}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-950 p-4 space-y-2">
              <span className="font-condensed uppercase tracking-wider text-xs text-zinc-500">
                Active Guardrail &amp; Intent
              </span>
              <div className="text-xs space-y-1 font-mono">
                <div>Obj: {plan.intent.objective}</div>
                <div>
                  Guard: {plan.intent.secondary_metric} {plan.intent.secondary_operator}{" "}
                  {plan.intent.secondary_limit_pct}%
                </div>
                <div>Cutoff: {plan.as_of}</div>
                {plan.intent.shared_caps.map((sc, i) => (
                  <div key={i} className="text-amber-600 dark:text-amber-400">
                    Shared cap: {sc.ad_ids.join("+")} &lt;= ${sc.cap_usd}
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-950 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-condensed uppercase tracking-wider text-xs text-zinc-500">
                  Evidence Provenance ({plan.evidence_refs.length})
                </span>
              </div>
              <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                {plan.evidence_refs.map((ref, i) => (
                  <button
                    key={i}
                    onClick={() => onOpenEvidence(ref.source_id)}
                    className="w-full text-left rounded-lg border border-paper-200 dark:border-obsidian-800 p-2 hover:border-emerald-500 transition flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-400">
                        {ref.source_id}
                      </div>
                      <div className="text-[11px] text-zinc-600 dark:text-zinc-400 line-clamp-2">
                        {ref.detail}
                      </div>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-zinc-400 shrink-0 mt-1" />
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

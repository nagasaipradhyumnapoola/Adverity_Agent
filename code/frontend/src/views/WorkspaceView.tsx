import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Search,
  Send,
  ShieldCheck,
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
  const [rightTab, setRightTab] = useState<"queue" | "verify" | "evidence">("queue");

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
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* MAIN INVESTIGATION AREA (Left/Center 8 columns) */}
      <div className="xl:col-span-8 space-y-4">
        {/* Request Card */}
        <div className="rounded-2xl border border-paper-300 dark:border-obsidian-800 bg-white dark:bg-obsidian-900 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-full bg-zinc-900 text-white dark:bg-white dark:text-obsidian-950">
                {selectedCaseId}
              </span>
              <span className="font-mono text-xs text-zinc-500">
                {currentReq?.campaign_id} • as_of={currentReq?.as_of} • budget=${currentReq?.budget_usd}
              </span>
            </div>
            <button
              onClick={() => setShowFlow((v) => !v)}
              className="text-[11px] font-mono px-3 py-1 rounded-full border border-paper-300 dark:border-obsidian-700 hover:border-zinc-500 transition"
            >
              {showFlow ? "Hide Execution Graph" : "Show Execution Graph"}
            </button>
          </div>
          <p className="text-sm text-zinc-800 dark:text-zinc-200 leading-relaxed font-medium">
            {currentReq?.question}
          </p>
        </div>

        {/* Live End-to-End Tool-Calling Flowchart */}
        {showFlow && (
          <ArchitectureFlowchart
            trace={plan?.trace}
            caseId={plan?.case_id}
            verdict={plan?.verification_verdict}
            compact
          />
        )}

        {/* Decision Plan & Interactive Q&A */}
        {loading ? (
          <div className="rounded-2xl border border-paper-300 dark:border-obsidian-800 bg-white dark:bg-obsidian-900 p-8 text-center text-xs font-mono text-zinc-500">
            Running Adverity Agent orchestrator &amp; independent verifier...
          </div>
        ) : (
          plan && (
            <div className="rounded-2xl border border-paper-300 dark:border-obsidian-800 bg-white dark:bg-obsidian-900 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-editorial text-base font-bold">Verified Decision Plan</h3>
                <span className="font-mono text-xs text-zinc-500">
                  Unallocated: ${plan.unallocated_budget_usd}
                </span>
              </div>

              <div className="rounded-xl bg-emerald-500/8 border border-emerald-500/25 p-3.5 text-xs leading-relaxed text-zinc-800 dark:text-zinc-200">
                {plan.rationale}
              </div>

              {/* Funded Allocations */}
              <div>
                <div className="font-mono uppercase tracking-wider text-[11px] text-zinc-500 mb-2">
                  Recommended Capital Allocations ({plan.allocations.length})
                </div>
                {plan.allocations.length === 0 ? (
                  <div className="text-xs font-mono text-amber-600 dark:text-amber-400">
                    No eligible placements funded — $0 allocated (${plan.unallocated_budget_usd} held).
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {plan.allocations.map((a, i) => (
                      <div
                        key={i}
                        className="rounded-xl border border-paper-300 dark:border-obsidian-800 bg-paper-50 dark:bg-obsidian-950 p-3 flex items-center justify-between"
                      >
                        <div>
                          <div className="font-mono text-xs font-bold">{a.ad_variant_id}</div>
                          <div className="font-mono text-[11px] text-zinc-500">{a.scope.scope_id}</div>
                        </div>
                        <div className="font-editorial text-lg font-bold text-emerald-700 dark:text-emerald-400">
                          ${a.allocation_usd}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Root-Cause Diagnoses */}
              <div>
                <div className="font-mono uppercase tracking-wider text-[11px] text-zinc-500 mb-2">
                  Root-Cause Funnel Diagnoses
                </div>
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {plan.funnel_diagnoses.map((fd, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-paper-200 dark:border-obsidian-800 p-2.5 text-xs flex items-start gap-2"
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
              <div className="pt-3 border-t border-paper-300 dark:border-obsidian-800 space-y-2.5">
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_QUESTIONS.map((pq) => (
                    <button
                      key={pq}
                      onClick={() => handleAsk(pq)}
                      className="text-[11px] px-3 py-1 rounded-full border border-paper-300 dark:border-obsidian-700 bg-paper-50 dark:bg-obsidian-950 hover:border-emerald-500 transition"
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
                        className={`rounded-xl p-3 text-xs ${
                          m.role === "user"
                            ? "bg-zinc-900 text-white dark:bg-obsidian-800 ml-8"
                            : "bg-paper-50 dark:bg-obsidian-950 border border-paper-300 dark:border-obsidian-800 mr-4"
                        }`}
                      >
                        <div className="whitespace-pre-wrap">{m.text}</div>
                        {m.tools && (
                          <div className="mt-1.5 flex flex-wrap gap-1 font-mono text-[10px] text-emerald-700 dark:text-emerald-300">
                            {m.tools.map((t) => (
                              <span key={t} className="px-1.5 py-0.5 rounded bg-emerald-500/12">
                                {t}()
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
                    placeholder="Ask Adverity Agent about this case..."
                    className="flex-1 px-3.5 py-2 text-xs rounded-full border border-paper-300 dark:border-obsidian-700 bg-paper-50 dark:bg-obsidian-950 focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="submit"
                    disabled={asking}
                    className="px-4 py-2 rounded-full bg-zinc-900 text-white dark:bg-white dark:text-obsidian-950 text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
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

      {/* RIGHT BAR: Case Queue, Verification & Provenance */}
      <aside className="xl:col-span-4 rounded-2xl border border-paper-300 dark:border-obsidian-800 bg-white dark:bg-obsidian-900 flex flex-col max-h-[860px] overflow-hidden">
        {/* Right Bar Pill Switcher */}
        <div className="p-3 border-b border-paper-300 dark:border-obsidian-800 flex items-center justify-between gap-2 bg-paper-50 dark:bg-obsidian-950">
          <div className="flex gap-1 p-0.5 rounded-full bg-paper-200 dark:bg-obsidian-800 w-full">
            {(
              [
                { id: "queue", label: "Cases" },
                { id: "verify", label: "Verifier" },
                { id: "evidence", label: "Evidence" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                onClick={() => setRightTab(t.id)}
                className={`flex-1 py-1 rounded-full text-[11px] font-medium transition ${
                  rightTab === t.id
                    ? "bg-white dark:bg-obsidian-900 text-zinc-900 dark:text-white shadow-sm"
                    : "text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {rightTab === "queue" && (
          <>
            <div className="p-3 border-b border-paper-200 dark:border-obsidian-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10.5px] uppercase text-zinc-500">Request Queue</span>
                <div className="flex rounded-full border border-paper-300 dark:border-obsidian-700 overflow-hidden text-[10px] font-mono">
                  {(["sample", "scored", "all"] as const).map((sp) => (
                    <button
                      key={sp}
                      onClick={() => setSplitFilter(sp)}
                      className={`px-2.5 py-0.5 uppercase ${
                        splitFilter === sp
                          ? "bg-zinc-900 text-white dark:bg-emerald-500 dark:text-obsidian-950"
                          : "text-zinc-500"
                      }`}
                    >
                      {sp}
                    </button>
                  ))}
                </div>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-zinc-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search case_id or prompt..."
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-paper-300 dark:border-obsidian-700 bg-paper-50 dark:bg-obsidian-950"
                />
              </div>
              <select
                value={campaignFilter}
                onChange={(e) => setCampaignFilter(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-paper-300 dark:border-obsidian-700 bg-paper-50 dark:bg-obsidian-950"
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
              {filteredCases.slice(0, 150).map((c) => {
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
                        ? "bg-emerald-500/10 border-r-2 border-emerald-500"
                        : "hover:bg-paper-50 dark:hover:bg-obsidian-950"
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono text-[10.5px] mb-1">
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">{c.case_id}</span>
                      <span className="text-zinc-500">
                        {c.campaign_id} • ${c.budget_usd}
                      </span>
                    </div>
                    <p className="text-[11.5px] text-zinc-600 dark:text-zinc-400 line-clamp-2">{c.question}</p>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {rightTab === "verify" && plan && (
          <div className="p-4 space-y-4 overflow-y-auto">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs uppercase text-zinc-500">Independent Verifier</span>
              <span
                className={`font-mono text-xs px-2.5 py-0.5 rounded-full font-bold ${
                  plan.verification_verdict === "PASS"
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    : "bg-red-500/15 text-red-700 dark:text-red-300"
                }`}
              >
                {plan.verification_verdict}
              </span>
            </div>
            <div className="space-y-2">
              {plan.verification_checks.map((chk) => (
                <div key={chk.check_name} className="text-[11.5px] flex items-start gap-2 rounded-lg border border-paper-200 dark:border-obsidian-800 p-2.5">
                  <ShieldCheck
                    className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${chk.passed ? "text-emerald-500" : "text-red-500"}`}
                  />
                  <div className="min-w-0">
                    <div className="font-mono text-[10.5px] font-semibold break-all">{chk.check_name}</div>
                    <div className="text-zinc-500 text-[11px] break-words">{chk.detail}</div>
                  </div>
                </div>
              ))}
            </div>
            <div className="pt-2 border-t border-paper-200 dark:border-obsidian-800 text-xs font-mono space-y-1">
              <div className="text-zinc-500 uppercase text-[10px]">Compiled Guardrail</div>
              <div>Objective: {plan.intent.objective}</div>
              <div>
                Limit: {plan.intent.secondary_metric} {plan.intent.secondary_operator}{" "}
                {plan.intent.secondary_limit_pct}%
              </div>
              {plan.intent.shared_caps.map((sc, i) => (
                <div key={i} className="text-amber-600">
                  Shared cap: {sc.ad_ids.join("+")} &lt;= ${sc.cap_usd}
                </div>
              ))}
            </div>
          </div>
        )}

        {rightTab === "evidence" && plan && (
          <div className="p-3 space-y-1.5 overflow-y-auto">
            {plan.evidence_refs.map((ref, i) => (
              <button
                key={i}
                onClick={() => onOpenEvidence(ref.source_id)}
                className="w-full text-left rounded-lg border border-paper-200 dark:border-obsidian-800 p-2.5 hover:border-emerald-500 transition flex items-start justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-mono text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-400">
                    {ref.source_id}
                  </div>
                  <div className="text-[11px] text-zinc-600 dark:text-zinc-400 line-clamp-2">{ref.detail}</div>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-zinc-400 shrink-0 mt-1" />
              </button>
            ))}
          </div>
        )}
      </aside>
    </div>
  );
};

import React, { useState } from "react";
import { CampaignSummary, DecisionPlan } from "../types";
import { BudgetView } from "./BudgetView";
import { CampaignsView } from "./CampaignsView";
import { CreativeView } from "./CreativeView";
import { ExperimentsView } from "./ExperimentsView";

interface Props {
  campaigns: CampaignSummary[];
  selectedCaseId: string;
  plan: DecisionPlan | null;
  onSelectCase: (id: string) => void;
}

export const IntelligenceView: React.FC<Props> = ({
  campaigns,
  selectedCaseId,
  plan,
  onSelectCase,
}) => {
  const [tab, setTab] = useState<"budget" | "creative" | "experiments" | "campaigns">("budget");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-editorial text-2xl font-bold">Domain Intelligence Suite</h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Inspect mathematical optimization, creative clearances, A/B causal checks, and campaign briefs for{" "}
            <span className="font-mono text-zinc-800 dark:text-zinc-200">{selectedCaseId}</span>.
          </p>
        </div>

        {/* Clean Floating Pill Sub-Nav */}
        <div className="inline-flex items-center gap-1 p-1 rounded-full bg-paper-200 dark:bg-obsidian-900 border border-paper-300 dark:border-obsidian-800">
          {(
            [
              { id: "budget", label: "Budget & What-If" },
              { id: "creative", label: "Creative & OCR" },
              { id: "experiments", label: "Experiments" },
              { id: "campaigns", label: "Campaigns & Cutoffs" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition ${
                tab === item.id
                  ? "bg-white dark:bg-obsidian-800 text-zinc-900 dark:text-white shadow-sm"
                  : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {tab === "budget" && <BudgetView plan={plan} />}
      {tab === "creative" && <CreativeView plan={plan} />}
      {tab === "experiments" && <ExperimentsView plan={plan} />}
      {tab === "campaigns" && (
        <CampaignsView
          campaigns={campaigns}
          selectedCaseId={selectedCaseId}
          plan={plan}
          onSelectCase={onSelectCase}
        />
      )}
    </div>
  );
};

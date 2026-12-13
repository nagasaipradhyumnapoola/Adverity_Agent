import React, { useEffect, useState } from "react";
import { api } from "./api";
import { Shell } from "./components/Shell";
import { CampaignSummary, CaseSummary, DecisionPlan, NavSection } from "./types";
import { BackendView } from "./views/BackendView";
import { LandingView } from "./views/LandingView";
import { RunsView } from "./views/RunsView";
import { WorkspaceView } from "./views/WorkspaceView";

export function App() {
  const [section, setSection] = useState<NavSection>("overview");
  const [datasetStatus, setDatasetStatus] = useState<Record<string, unknown> | null>(null);
  const [campaigns, setCampaigns] = useState<CampaignSummary[]>([]);
  const [cases, setCases] = useState<CaseSummary[]>([]);
  const [selectedCaseId, setSelectedCaseId] = useState<string>("case_01");
  const [activePlan, setActivePlan] = useState<DecisionPlan | null>(null);
  const [loadingPlan, setLoadingPlan] = useState<boolean>(false);

  useEffect(() => {
    api.datasetStatus().then(setDatasetStatus).catch(() => {});
    api.campaigns().then(setCampaigns).catch(() => {});
    api.cases().then(setCases).catch(() => {});
  }, []);

  useEffect(() => {
    if (!selectedCaseId) return;
    setLoadingPlan(true);
    api
      .solveCase(selectedCaseId)
      .then((p) => setActivePlan(p))
      .catch(() => {})
      .finally(() => setLoadingPlan(false));
  }, [selectedCaseId]);

  return (
    <Shell activeSection={section} onSelectSection={setSection}>
      {section === "overview" && (
        <LandingView datasetStatus={datasetStatus} onNavigate={setSection} />
      )}
      {section === "workspace" && (
        <WorkspaceView
          campaigns={campaigns}
          cases={cases}
          selectedCaseId={selectedCaseId}
          onSelectCase={setSelectedCaseId}
          plan={activePlan}
          loading={loadingPlan}
        />
      )}
      {section === "backend" && <BackendView activePlan={activePlan} />}
      {section === "runs" && <RunsView />}
    </Shell>
  );
}

export default App;

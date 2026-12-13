import React, { useEffect, useState } from "react";
import { api } from "./api";
import { Shell } from "./components/Shell";
import { CampaignSummary, CaseSummary, DecisionPlan, NavSection } from "./types";
import { BackendView } from "./views/BackendView";
import { EvidenceView } from "./views/EvidenceView";
import { IntelligenceView } from "./views/IntelligenceView";
import { LandingView } from "./views/LandingView";
import { RunsView } from "./views/RunsView";
import { WorkspaceView } from "./views/WorkspaceView";

export function App() {
  const [section, setSection] = useState<NavSection>("overview");
  const [dark, setDark] = useState<boolean>(false);
  const [datasetStatus, setDatasetStatus] = useState<Record<string, unknown> | null>(null);
  const [campaigns, setCampaigns] = useState<CampaignSummary[]>([]);
  const [cases, setCases] = useState<CaseSummary[]>([]);
  const [selectedCaseId, setSelectedCaseId] = useState<string>("case_01");
  const [activePlan, setActivePlan] = useState<DecisionPlan | null>(null);
  const [loadingPlan, setLoadingPlan] = useState<boolean>(false);
  const [activeSourceId, setActiveSourceId] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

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

  const openEvidence = (sourceId: string) => {
    setActiveSourceId(sourceId);
    setSection("evidence");
  };

  return (
    <Shell
      activeSection={section}
      onSelectSection={setSection}
      dark={dark}
      onToggleDark={() => setDark((d) => !d)}
      selectedCaseId={selectedCaseId}
    >
      {section === "overview" && (
        <LandingView
          datasetStatus={datasetStatus}
          activePlan={activePlan}
          onNavigate={setSection}
          onSelectCase={setSelectedCaseId}
        />
      )}
      {section === "workspace" && (
        <WorkspaceView
          campaigns={campaigns}
          cases={cases}
          selectedCaseId={selectedCaseId}
          onSelectCase={setSelectedCaseId}
          plan={activePlan}
          loading={loadingPlan}
          onOpenEvidence={openEvidence}
        />
      )}
      {section === "backend" && <BackendView activePlan={activePlan} />}
      {section === "intelligence" && (
        <IntelligenceView
          campaigns={campaigns}
          selectedCaseId={selectedCaseId}
          plan={activePlan}
          onSelectCase={(cid) => {
            setSelectedCaseId(cid);
            setSection("workspace");
          }}
        />
      )}
      {section === "evidence" && (
        <EvidenceView
          plan={activePlan}
          activeSourceId={activeSourceId}
          onSelectSourceId={setActiveSourceId}
        />
      )}
      {section === "runs" && <RunsView />}
    </Shell>
  );
}

export default App;

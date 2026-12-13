import React, { useEffect, useState } from "react";
import { api } from "./api";
import { Shell } from "./components/Shell";
import { CampaignSummary, CaseSummary, DecisionPlan, NavSection } from "./types";
import { BackendView } from "./views/BackendView";
import { CampaignsView } from "./views/CampaignsView";
import { LandingView } from "./views/LandingView";
import { OverviewView } from "./views/OverviewView";
import { RunsView } from "./views/RunsView";
import { SettingsView } from "./views/SettingsView";
import { WorkspaceView } from "./views/WorkspaceView";

export function App() {
  const [section, setSection] = useState<NavSection>("overview");
  const [datasetStatus, setDatasetStatus] = useState<Record<string, unknown> | null>(null);
  const [campaigns, setCampaigns] = useState<CampaignSummary[]>([]);
  const [cases, setCases] = useState<CaseSummary[]>([]);
  const [selectedCaseId, setSelectedCaseId] = useState<string>("case_01");
  const [activePlan, setActivePlan] = useState<DecisionPlan | null>(null);
  const [loadingPlan, setLoadingPlan] = useState(false);

  const loadMetadata = () => {
    api.datasetStatus().then(setDatasetStatus).catch(() => {});
    api.campaigns().then(setCampaigns).catch(() => {});
    api
      .cases()
      .then((rows) => {
        setCases(rows);
        if (rows.length > 0 && !rows.some((r) => r.case_id === selectedCaseId)) {
          setSelectedCaseId(rows[0].case_id);
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadMetadata();
  }, []);

  useEffect(() => {
    if (!selectedCaseId) return;
    let cancelled = false;
    setActivePlan(null);
    setLoadingPlan(true);
    api
      .solveCase(selectedCaseId)
      .then((plan) => { if (!cancelled) setActivePlan(plan); })
      .catch(() => { if (!cancelled) setActivePlan(null); })
      .finally(() => { if (!cancelled) setLoadingPlan(false); });
    return () => { cancelled = true; };
  }, [selectedCaseId]);

  const enterAgent = (caseId?: string) => {
    if (caseId) setSelectedCaseId(caseId);
    setSection("workspace");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <Shell activeSection={section} onSelectSection={setSection}>
      {section === "overview" && (
        <LandingView datasetStatus={datasetStatus} onOpenAgent={enterAgent} />
      )}
      {section === "dashboard" && (
        <OverviewView
          datasetStatus={datasetStatus}
          campaigns={campaigns}
          cases={cases}
          onOpenCase={(cid) => enterAgent(cid)}
          onNavigate={setSection}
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
        />
      )}
      {section === "campaigns" && (
        <CampaignsView
          campaigns={campaigns}
          selectedCaseId={selectedCaseId}
          plan={activePlan}
          onSelectCase={(cid) => enterAgent(cid)}
        />
      )}
      {section === "backend" && <BackendView activePlan={activePlan} />}
      {section === "runs" && (
        <RunsView
          cases={cases}
          datasetStatus={datasetStatus}
          onDatasetChanged={loadMetadata}
          onOpenCase={(cid) => enterAgent(cid)}
        />
      )}
      {section === "settings" && (
        <SettingsView datasetStatus={datasetStatus} onDatasetChanged={loadMetadata} />
      )}
    </Shell>
  );
}

export default App;

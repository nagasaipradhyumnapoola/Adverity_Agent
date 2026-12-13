import { CampaignSummary, CaseSummary, DecisionPlan } from "./types";

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${res.status}: ${text}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => req<{ status: string; version: string }>("/api/health"),
  datasetStatus: () => req<Record<string, unknown>>("/api/dataset/status"),
  campaigns: () => req<CampaignSummary[]>("/api/campaigns"),
  campaignDetail: (id: string) => req<Record<string, unknown>>(`/api/campaigns/${id}`),
  cases: (params?: { split?: string; campaign_id?: string; search?: string }) => {
    const q = new URLSearchParams();
    if (params?.split) q.set("split", params.split);
    if (params?.campaign_id) q.set("campaign_id", params.campaign_id);
    if (params?.search) q.set("search", params.search);
    const qs = q.toString();
    return req<CaseSummary[]>(`/api/cases${qs ? `?${qs}` : ""}`);
  },
  caseDetail: (id: string) => req<Record<string, unknown>>(`/api/cases/${id}`),
  solveCase: (id: string, body?: { override_as_of?: string; override_budget_usd?: number }) =>
    req<DecisionPlan>(`/api/cases/${id}/solve`, {
      method: "POST",
      body: JSON.stringify(body ?? {}),
    }),
  agentQuery: (case_id: string, question: string) =>
    req<{ answer: string; tools_invoked: string[]; plan: DecisionPlan }>("/api/agent/query", {
      method: "POST",
      body: JSON.stringify({ case_id, question }),
    }),
  optimize: (body: {
    case_id: string;
    budget_usd?: number;
    secondary_limit_pct?: number;
    secondary_operator?: string;
    excluded_ad_ids?: string[];
    excluded_scope_ids?: string[];
  }) =>
    req<{
      baseline: { budget_usd: number; allocations: DecisionPlan["allocations"]; unallocated_budget_usd: number };
      simulated: {
        budget_usd: number;
        allocations: DecisionPlan["allocations"];
        unallocated_budget_usd: number;
        binding_constraints: string[];
        projected_outcomes: number;
        projected_net_value_usd: number;
        solver_method: string;
      };
    }>("/api/optimize", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  analyzeCreative: (ad_id: string, delivery_id?: string, as_of?: string) =>
    req<Record<string, unknown>>("/api/creatives/analyze", {
      method: "POST",
      body: JSON.stringify({ ad_id, delivery_id, as_of }),
    }),
  designExperiment: (body: {
    case_id: string;
    budget_per_arm_usd?: number;
    setup_fee_usd?: number;
    test_deadline?: string;
  }) =>
    req<{ case_id: string; proposed_experiment: Record<string, unknown> }>("/api/experiments/design", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  evidence: (source_id: string) => req<Record<string, unknown>>(`/api/evidence/${source_id}`),
  createRun: (body: { split: string; case_ids?: string[]; auto_evaluate?: boolean; export_to_root?: boolean }) =>
    req<{ run_id: string; status: string; total: number }>("/api/runs", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  listRuns: () => req<Array<Record<string, unknown>>>("/api/runs"),
  getRun: (run_id: string) => req<Record<string, unknown>>(`/api/runs/${run_id}`),
  cancelRun: (run_id: string) => req<Record<string, unknown>>(`/api/runs/${run_id}/cancel`, { method: "POST" }),
  evaluateRun: (run_id: string) => req<Record<string, unknown>>(`/api/runs/${run_id}/evaluate`, { method: "POST" }),
  usage: (run_id?: string) => req<Record<string, unknown>>(`/api/usage${run_id ? `?run_id=${run_id}` : ""}`),
  getSettings: () => req<Record<string, unknown>>("/api/settings"),
  updateSettings: (body: Record<string, unknown>) =>
    req<Record<string, unknown>>("/api/settings", { method: "POST", body: JSON.stringify(body) }),
  reloadDataset: () =>
    req<Record<string, unknown>>("/api/dataset/reload", { method: "POST" }),
  uploadRequestsCsv: (csv_text: string) =>
    req<{ loaded_count: number; case_ids: string[]; split: string }>("/api/dataset/upload-requests", {
      method: "POST",
      body: JSON.stringify({ csv_text }),
    }),
  retryFailedRun: (run_id: string) =>
    req<Record<string, unknown>>(`/api/runs/${run_id}/retry-failed`, { method: "POST" }),
  prepareSubmission: () =>
    req<Record<string, unknown>>("/api/submission/prepare", { method: "POST" }),
};

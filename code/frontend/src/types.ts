export type NavSection =
  | "overview"
  | "workspace"
  | "campaigns"
  | "budget"
  | "creative"
  | "experiments"
  | "evidence"
  | "runs"
  | "settings";

export interface TraceStep {
  step_id: string;
  node_id: string;
  tool_name: string;
  phase: string;
  status: "ok" | "warning" | "repaired" | "failed" | "skipped";
  duration_ms: number;
  summary: string;
  inputs: Record<string, unknown>;
  outputs: Record<string, unknown>;
}

export interface VerificationCheck {
  check_name: string;
  passed: boolean;
  severity: string;
  detail: string;
  repaired: boolean;
}

export interface CandidateEvaluation {
  ad_variant_id: string;
  scope_id: string;
  delivery_id?: string | null;
  country?: string | null;
  region?: string | null;
  audience?: string | null;
  platform?: string | null;
  channel?: string | null;
  scope_eligible: boolean;
  scope_cap_usd: number;
  effective_ad_cap_usd?: number | null;
  creative_cleared: boolean;
  creative_clearance_reason?: string | null;
  is_indivisible_block: boolean;
  block_price_usd?: number | null;
  signed_contribution_per_outcome_usd?: number | null;
  spend_usd: number;
  impressions: number;
  clicks: number;
  qualifying_outcomes: number | null;
  outcome_status: string;
  primary: { name: string; value: number | null; unit: string; status: string };
  secondary: {
    name: string;
    value: number | null;
    unit: string;
    status: string;
    operator: string;
    limit: number;
    meets_limit: boolean | null;
  };
  net_value_usd?: number | null;
  net_value_per_dollar?: number | null;
  eligible_for_funding: boolean;
  rejection_reasons: string[];
  funnel_stages: Record<string, unknown>;
  source_ids: string[];
}

export interface FunnelDiagnosis {
  ad_variant_id: string;
  scope_id: string;
  stages: Record<string, unknown>;
  bottleneck_stage?: string | null;
  symptom: string;
  root_cause: string;
  classification: string;
  supporting_sources: string[];
}

export interface DecisionPlan {
  case_id: string;
  campaign_id: string;
  as_of: string;
  budget_usd: number;
  intent: {
    objective: string;
    success_event: string;
    secondary_metric: string;
    secondary_operator: string;
    secondary_limit_pct: number;
    is_discrete_block: boolean;
    is_full_budget_alternative: boolean;
    shared_caps: Array<{ ad_ids: string[]; cap_usd: number; source_text: string }>;
    extracted_clauses: Array<{ field: string; value: string; source: string }>;
  };
  allocations: Array<{ ad_variant_id: string; scope: { scope_id: string }; allocation_usd: number }>;
  unallocated_budget_usd: number;
  decision_metrics: Array<Record<string, unknown>>;
  creative_recommendations: Array<{
    ad_variant_id: string | null;
    element: string;
    reference?: string;
    proposed_change: string;
    reason?: string;
    source_id?: string;
  }>;
  comparisons: Array<Record<string, unknown>>;
  evidence_refs: Array<{ source_id: string; detail: string }>;
  rationale: string;
  candidates: CandidateEvaluation[];
  funnel_diagnoses: FunnelDiagnosis[];
  stress_tests: Array<Record<string, unknown>>;
  verification_verdict: "PASS" | "FAIL" | "UNCERTAIN";
  verification_checks: VerificationCheck[];
  repair_attempts: number;
  trace: TraceStep[];
}

export interface CaseSummary {
  split: "sample" | "scored";
  case_id: string;
  campaign_id: string;
  question: string;
  as_of: string;
  decision_deadline: string;
  budget_usd: number;
  objective: string;
  success_event: string;
  secondary_metric: string;
  secondary_operator: string;
  secondary_limit_pct: number;
}

export interface CampaignSummary {
  campaign_id: string;
  title: string;
  filename: string;
  sample_cases: number;
  scored_cases: number;
  ad_count: number;
  peer_ad_count: number;
}

"""Canonical Pydantic data models for Adverity Agent."""
from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, Field


class MarketingRequest(BaseModel):
    case_id: str
    campaign_id: str
    question: str
    as_of: str
    decision_deadline: str
    budget_usd: float
    objective: str
    success_event: str
    outcome_value_usd: float | None = None
    incentive_cost_usd: float | None = None
    secondary_metric: str
    secondary_operator: str
    secondary_limit_pct: float


class ScopeRecord(BaseModel):
    scope_id: str
    case_id: str | None = None
    country: str | None = None
    region: str | None = None
    audience: str | None = None
    platform: str | None = None
    channel: str | None = None
    device: str | None = None
    os: str | None = None
    language: str | None = None
    age_band: str | None = None
    eligible: int | None = None
    max_spend_usd: float | None = None


class AdRecord(BaseModel):
    ad_id: str
    campaign_id: str
    ad_copy: str | None = None
    cta: str | None = None
    media_path: str | None = None
    ad_source: str
    brand: str | None = None


class AdLimitRecord(BaseModel):
    limit_id: str
    scope_id: str
    ad_id: str
    max_spend_usd: float | None = None
    remaining_capacity: int | None = None
    effective_on: str
    reported_on: str
    reason: str
    is_visible_at_cutoff: bool = True
    is_effective_at_cutoff: bool = True


class DeliveryRecord(BaseModel):
    delivery_id: str
    scope_id: str
    ad_id: str
    delivery_date: str
    impressions: int | None = 0
    clicks: int | None = 0
    interactions: int | None = None
    video_starts: int | None = None
    spend_usd: float


class OutcomeSnapshot(BaseModel):
    report_id: str
    delivery_id: str
    event: str
    stage: str
    count: int | None = None
    reported_on: str
    settles_on: str | None = None
    measurement_definition: str | None = None
    status: Literal["confirmed", "pending", "unavailable", "partial_window", "projected"] = "confirmed"


class SecondarySnapshot(BaseModel):
    report_id: str
    delivery_id: str
    metric: str
    numerator: int | None = None
    denominator: int | None = None
    window_days: int | None = None
    reported_on: str
    settles_on: str | None = None
    value_pct: float | None = None
    status: Literal["confirmed", "pending", "unavailable", "partial_window", "projected"] = "confirmed"


class SharedCapRule(BaseModel):
    ad_ids: list[str]
    cap_usd: float
    effective_on: str | None = None
    reported_on: str | None = None
    source_text: str


class TestSpecRule(BaseModel):
    media_per_arm_usd: float | None = None
    total_media_usd: float | None = None
    setup_fee_usd: float = 0.0
    total_cost_usd: float | None = None
    start_date: str | None = None
    min_recipients_per_arm: int | None = None
    available_per_arm: int | None = None
    daily_capacity_per_arm: int | None = None
    review_days: int | None = None
    slot_name: str | None = None
    source_id: str | None = None
    source_text: str = ""


class BusinessIntent(BaseModel):
    case_id: str
    campaign_id: str
    as_of: str
    decision_deadline: str
    budget_usd: float
    objective: str
    success_event: str
    outcome_value_usd: float | None = None
    incentive_cost_usd: float = 0.0
    secondary_metric: str
    secondary_operator: str
    secondary_limit_pct: float
    is_discrete_block: bool = False
    is_full_budget_alternative: bool = False
    max_one_block: bool = False
    rounding_mode: str = "floor"
    shared_caps: list[SharedCapRule] = Field(default_factory=list)
    needs_creative_rec: bool = False
    needs_new_creative_brief: bool = False
    needs_video_segment_analysis: bool = False
    needs_completed_ab: bool = False
    needs_proposed_ab: bool = False
    needs_peer_analysis: bool = False
    needs_stress_test: bool = False
    needs_headroom: bool = False
    needs_forecast: bool = False
    explicit_delivery_refs: list[str] = Field(default_factory=list)
    test_deadline: str | None = None
    test_budget_per_arm_usd: float | None = None
    test_setup_fee_usd: float | None = None
    test_question_text: str | None = None
    ad_contributions_usd: dict[str, float] = Field(default_factory=dict)
    extracted_clauses: list[dict[str, str]] = Field(default_factory=list)


class MetricDetail(BaseModel):
    name: str
    value: float | None
    unit: str
    status: str


class SecondaryMetricDetail(MetricDetail):
    operator: str
    limit: float
    meets_limit: bool | None


class CandidateEvaluation(BaseModel):
    ad_variant_id: str
    scope_id: str
    delivery_id: str | None = None
    country: str | None = None
    region: str | None = None
    audience: str | None = None
    platform: str | None = None
    channel: str | None = None
    scope_eligible: bool
    scope_cap_usd: float
    effective_ad_cap_usd: float | None = None
    creative_cleared: bool = True
    creative_clearance_reason: str | None = None
    is_indivisible_block: bool = False
    block_price_usd: float | None = None
    signed_contribution_per_outcome_usd: float | None = None
    spend_usd: float
    impressions: int
    clicks: int
    qualifying_outcomes: int | None
    outcome_status: str
    primary: MetricDetail
    secondary: SecondaryMetricDetail
    net_value_usd: float | None = None
    net_value_per_dollar: float | None = None
    eligible_for_funding: bool
    rejection_reasons: list[str] = Field(default_factory=list)
    funnel_stages: dict[str, Any] = Field(default_factory=dict)
    source_ids: list[str] = Field(default_factory=list)


class FunnelDiagnosis(BaseModel):
    ad_variant_id: str
    scope_id: str
    stages: dict[str, int | float | None]
    bottleneck_stage: str | None = None
    symptom: str
    root_cause: str
    classification: Literal[
        "confirmed_finding",
        "evidence_supported_hypothesis",
        "unresolved_possibility",
        "contradicted_explanation",
    ]
    supporting_sources: list[str] = Field(default_factory=list)


class TraceStep(BaseModel):
    step_id: str
    node_id: str
    tool_name: str
    phase: str
    status: Literal["ok", "warning", "repaired", "failed", "skipped"] = "ok"
    duration_ms: float
    summary: str
    inputs: dict[str, Any] = Field(default_factory=dict)
    outputs: dict[str, Any] = Field(default_factory=dict)


class VerificationCheck(BaseModel):
    check_name: str
    passed: bool
    severity: Literal["critical", "warning", "info"] = "critical"
    detail: str
    repaired: bool = False


class DecisionPlan(BaseModel):
    case_id: str
    campaign_id: str
    as_of: str
    budget_usd: float
    intent: BusinessIntent
    allocations: list[dict[str, Any]]
    unallocated_budget_usd: float
    decision_metrics: list[dict[str, Any]]
    creative_recommendations: list[dict[str, Any]]
    comparisons: list[dict[str, Any]]
    evidence_refs: list[dict[str, str]]
    rationale: str
    candidates: list[CandidateEvaluation] = Field(default_factory=list)
    funnel_diagnoses: list[FunnelDiagnosis] = Field(default_factory=list)
    stress_tests: list[dict[str, Any]] = Field(default_factory=list)
    verification_verdict: Literal["PASS", "FAIL", "UNCERTAIN"] = "PASS"
    verification_checks: list[VerificationCheck] = Field(default_factory=list)
    repair_attempts: int = 0
    trace: list[TraceStep] = Field(default_factory=list)

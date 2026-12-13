"""Phase 5: Funnel Reconstruction & Root-Cause Marketing Intelligence."""
from __future__ import annotations

from typing import Any

from backend.intelligence.finance import check_secondary_limit, compute_cost_per_outcome, compute_ctr_and_cpc
from backend.schemas.models import (
    AdRecord,
    BusinessIntent,
    DeliveryRecord,
    FunnelDiagnosis,
    OutcomeSnapshot,
    ScopeRecord,
    SecondarySnapshot,
)


def diagnose_candidate_funnel(
    *,
    delivery: DeliveryRecord,
    scope: ScopeRecord,
    ad: AdRecord | None,
    intent: BusinessIntent,
    funnel_snaps: list[OutcomeSnapshot],
    outcome_snap: OutcomeSnapshot | None,
    secondary_snap: SecondarySnapshot | None,
    creative_cleared: bool,
    creative_clearance_reason: str | None,
    effective_ad_cap: float | None,
) -> tuple[dict[str, Any], FunnelDiagnosis]:
    """Reconstructs customer journey stages and classifies root-cause bottlenecks."""
    impressions = delivery.impressions or 0
    clicks = delivery.clicks or 0
    ctr_cpc = compute_ctr_and_cpc(impressions, clicks, delivery.spend_usd)
    funnel_map: dict[str, Any] = {
        "impressions": delivery.impressions,
        "interactions": delivery.interactions,
        "clicks": delivery.clicks,
        "video_starts": delivery.video_starts,
        "ctr_pct": ctr_cpc["ctr_pct"],
        "cpc_usd": ctr_cpc["cpc_usd"],
        "spend_usd": delivery.spend_usd,
    }
    mid_stage_name = None
    mid_stage_count = None
    for fs in funnel_snaps:
        funnel_map[fs.event] = fs.count
        if mid_stage_name is None and fs.count is not None:
            mid_stage_name = fs.event
            mid_stage_count = fs.count

    qualifying = outcome_snap.count if outcome_snap else None
    funnel_map["qualifying_outcomes"] = qualifying
    if qualifying is not None and clicks > 0:
        funnel_map["click_to_outcome_pct"] = round((qualifying / clicks) * 100.0, 2)
    if mid_stage_count and mid_stage_count > 0 and qualifying is not None:
        funnel_map["mid_to_outcome_pct"] = round((qualifying / mid_stage_count) * 100.0, 2)

    sources = [delivery.delivery_id, scope.scope_id]
    if outcome_snap:
        sources.append(outcome_snap.report_id)
    if secondary_snap:
        sources.append(secondary_snap.report_id)

    sec_ok = (
        check_secondary_limit(
            secondary_snap.value_pct, intent.secondary_operator, intent.secondary_limit_pct
        )
        if secondary_snap
        else None
    )

    # Determine primary root cause and classification
    if scope.eligible != 1:
        diag = FunnelDiagnosis(
            ad_variant_id=delivery.ad_id,
            scope_id=scope.scope_id,
            stages=funnel_map,
            bottleneck_stage="eligibility",
            symptom=f"Historical delivery logged {qualifying} outcomes in {scope.region or scope.scope_id}, but scope is ineligible.",
            root_cause="Audience or scope is marked ineligible (eligible=0) in case_scopes at cutoff.",
            classification="confirmed_finding",
            supporting_sources=sources,
        )
    elif scope.max_spend_usd is not None and scope.max_spend_usd <= 0:
        diag = FunnelDiagnosis(
            ad_variant_id=delivery.ad_id,
            scope_id=scope.scope_id,
            stages=funnel_map,
            bottleneck_stage="operational_capacity",
            symptom=f"Scope {scope.region or scope.scope_id} has historical outcomes ({qualifying}), but remaining scope cap is $0.",
            root_cause="Scope budget/inventory slot is closed (max_spend_usd = $0).",
            classification="confirmed_finding",
            supporting_sources=sources,
        )
    elif effective_ad_cap is not None and effective_ad_cap <= 0:
        diag = FunnelDiagnosis(
            ad_variant_id=delivery.ad_id,
            scope_id=scope.scope_id,
            stages=funnel_map,
            bottleneck_stage="creative_or_stock_clearance",
            symptom=f"Ad {delivery.ad_id} in {scope.scope_id} is blocked from receiving spend.",
            root_cause="Active ad_limit sets max_spend_usd = $0 (stock/appointment exhaustion or local market mismatch).",
            classification="confirmed_finding",
            supporting_sources=sources,
        )
    elif not creative_cleared:
        diag = FunnelDiagnosis(
            ad_variant_id=delivery.ad_id,
            scope_id=scope.scope_id,
            stages=funnel_map,
            bottleneck_stage="creative_clearance",
            symptom=f"Ad {delivery.ad_id} does not satisfy signed placement clearance for {scope.scope_id}.",
            root_cause=creative_clearance_reason or "Creative asset/copy/CTA does not match signed trafficking requirement.",
            classification="confirmed_finding",
            supporting_sources=sources,
        )
    elif secondary_snap is None or secondary_snap.status == "pending":
        diag = FunnelDiagnosis(
            ad_variant_id=delivery.ad_id,
            scope_id=scope.scope_id,
            stages=funnel_map,
            bottleneck_stage="measurement_maturity",
            symptom=f"Primary outcomes ({qualifying}) are visible, but {intent.secondary_metric} is pending/unsettled at cutoff {intent.as_of}.",
            root_cause=f"Secondary review window settles on {secondary_snap.settles_on if secondary_snap else 'unknown date'} after cutoff {intent.as_of}.",
            classification="confirmed_finding",
            supporting_sources=sources,
        )
    elif sec_ok is False:
        diag = FunnelDiagnosis(
            ad_variant_id=delivery.ad_id,
            scope_id=scope.scope_id,
            stages=funnel_map,
            bottleneck_stage="retention_or_quality_guardrail",
            symptom=f"Strong top-line/primary efficiency (CPO=${compute_cost_per_outcome(delivery.spend_usd, qualifying)}), but {intent.secondary_metric} is {secondary_snap.value_pct}% ({secondary_snap.numerator}/{secondary_snap.denominator}).",
            root_cause=f"Breaches client guardrail {intent.secondary_metric} {intent.secondary_operator} {intent.secondary_limit_pct}%.",
            classification="confirmed_finding",
            supporting_sources=sources,
        )
    elif outcome_snap is None or outcome_snap.status in ("pending", "unavailable"):
        diag = FunnelDiagnosis(
            ad_variant_id=delivery.ad_id,
            scope_id=scope.scope_id,
            stages=funnel_map,
            bottleneck_stage="outcome_reporting",
            symptom=f"Delivery has {delivery.clicks} clicks, but qualifying outcome ({intent.success_event}) is {outcome_snap.status if outcome_snap else 'unavailable'}.",
            root_cause="Outcome reconciliation has not settled by cutoff.",
            classification="confirmed_finding",
            supporting_sources=sources,
        )
    elif mid_stage_count and mid_stage_count > 0 and qualifying is not None and (qualifying / mid_stage_count) < 0.6:
        diag = FunnelDiagnosis(
            ad_variant_id=delivery.ad_id,
            scope_id=scope.scope_id,
            stages=funnel_map,
            bottleneck_stage=mid_stage_name or "post_click_fulfillment",
            symptom=f"High mid-funnel volume ({mid_stage_name}={mid_stage_count}) drops to {qualifying} qualifying outcomes.",
            root_cause="Significant post-action drop-off between initial action and verified/fulfilled qualifying outcome.",
            classification="evidence_supported_hypothesis",
            supporting_sources=sources,
        )
    else:
        diag = FunnelDiagnosis(
            ad_variant_id=delivery.ad_id,
            scope_id=scope.scope_id,
            stages=funnel_map,
            bottleneck_stage="none_cleared",
            symptom=f"Qualified and cleared: {qualifying} outcomes at ${compute_cost_per_outcome(delivery.spend_usd, qualifying)} CPO; {intent.secondary_metric}={secondary_snap.value_pct}%.",
            root_cause="Passes scope eligibility, creative clearance, temporal maturity, and secondary guardrail.",
            classification="confirmed_finding",
            supporting_sources=sources,
        )

    return funnel_map, diag

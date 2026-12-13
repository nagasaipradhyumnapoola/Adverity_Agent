"""Unit tests for Phase 6 financial formulas and Phase 7 constraint-aware optimization."""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from backend.intelligence.finance import (
    aggregate_deliveries,
    check_secondary_limit,
    compute_cohort_headroom,
    compute_cost_per_outcome,
    compute_net_value,
    project_block_outcomes,
)
from backend.optimization.solver import solve_allocation
from backend.schemas.models import (
    BusinessIntent,
    CandidateEvaluation,
    MetricDetail,
    SecondaryMetricDetail,
    SharedCapRule,
)


def test_financial_formulas_and_edge_cases() -> None:
    assert compute_cost_per_outcome(100.0, 0) is None
    assert compute_cost_per_outcome(100.0, None) is None
    assert compute_cost_per_outcome(55.0, 11) == 5.0
    assert compute_net_value(15, 26.0, 0.0, 61.0) == 329.0
    assert compute_net_value(10, 5.0, 1.0, 60.0) == -20.0  # signed negative value preserved
    assert project_block_outcomes(125.0, 1340.64, 280, rounding="floor") == 26
    assert check_secondary_limit(10.0, "<=", 10.0) is True
    assert check_secondary_limit(10.0, "<", 10.0) is False
    assert check_secondary_limit(94.0, ">=", 94.0) is True
    assert check_secondary_limit(None, "<=", 10.0) is None


def test_weighted_percentage_aggregation_never_averages_rates() -> None:
    # Cohort A: 1/10 = 10%, Cohort B: 9/90 = 10% -> combined 10/100 = 10%
    # Cohort C: 1/2 = 50%, Cohort D: 1/98 = 1.02% -> combined 2/100 = 2.0% (NOT avg 25.51%!)
    agg = aggregate_deliveries(
        [
            {"spend_usd": 50, "impressions": 1000, "clicks": 50, "qualifying_outcomes": 5, "sec_numerator": 1, "sec_denominator": 2},
            {"spend_usd": 50, "impressions": 1000, "clicks": 50, "qualifying_outcomes": 15, "sec_numerator": 1, "sec_denominator": 98},
        ]
    )
    assert agg["secondary_rate_pct"] == 2.0
    assert agg["cost_per_outcome"] == 5.0


def test_cohort_headroom_and_stress_test() -> None:
    hr = compute_cohort_headroom(1, 21, "<=", 9.0)
    assert hr["current_rate_pct"] == 4.76
    assert hr["plus_one_adverse_rate_pct"] == 9.52
    assert hr["plus_one_passes"] is False
    assert hr["additional_adverse_events_tolerated"] == 0


def _make_cand(ad_id: str, scope_id: str, spend: float, outcomes: int, scope_cap: float, ad_cap: float | None = None, eligible: bool = True) -> CandidateEvaluation:
    cpo = round(spend / outcomes, 2)
    return CandidateEvaluation(
        ad_variant_id=ad_id,
        scope_id=scope_id,
        scope_eligible=True,
        scope_cap_usd=scope_cap,
        effective_ad_cap_usd=ad_cap,
        spend_usd=spend,
        impressions=1000,
        clicks=50,
        qualifying_outcomes=outcomes,
        outcome_status="confirmed",
        primary=MetricDetail(name="cost_per_outcome", value=cpo, unit="USD", status="confirmed"),
        secondary=SecondaryMetricDetail(name="err", value=3.0, unit="percent", status="confirmed", operator="<=", limit=10.0, meets_limit=True),
        eligible_for_funding=eligible,
    )


def test_shared_cap_and_residual_scope_cap_optimization() -> None:
    intent = BusinessIntent(
        case_id="t1",
        campaign_id="c1",
        as_of="2026-10-06",
        decision_deadline="2026-10-09",
        budget_usd=150.0,
        objective="cost_per_outcome",
        success_event="ev",
        secondary_metric="err",
        secondary_operator="<=",
        secondary_limit_pct=10.0,
        shared_caps=[SharedCapRule(ad_ids=["ad_1", "ad_2"], cap_usd=110.0, source_text="test")],
    )
    cands = [
        _make_cand("ad_1", "sc_a", 50.0, 25, scope_cap=100.0, ad_cap=70.0),  # CPO=2.0
        _make_cand("ad_2", "sc_a", 50.0, 10, scope_cap=100.0),               # CPO=5.0
        _make_cand("ad_3", "sc_b", 50.0, 12, scope_cap=30.0),                # CPO=4.17
    ]
    res = solve_allocation(cands, intent)
    alloc_map = {(a["ad_variant_id"], a["scope"]["scope_id"]): a["allocation_usd"] for a in res["allocations"]}
    # ad_1 gets 70 (ad_cap), sc_a has 30 left, ad_3 gets 30 (sc_b), ad_2 gets min(30 sc_a, 40 shared) = 30
    assert alloc_map[("ad_1", "sc_a")] == 70
    assert alloc_map[("ad_3", "sc_b")] == 30
    assert alloc_map[("ad_2", "sc_a")] == 30
    assert res["unallocated_budget_usd"] == 20

"""Temporal cutoff, scope isolation, creative clearance, and adversarial verification tests."""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from backend.agent.orchestrator import AgentOrchestrator
from backend.evidence.engine import EvidenceStore


def test_strict_temporal_cutoff_prevents_future_leakage() -> None:
    store = EvidenceStore()
    # case_01 as_of=2026-06-05 -> Seattle ad_12 secondary-report_04 settles 2026-06-08, so pending at cutoff
    sec_at_cutoff = store.get_secondary_snapshot("delivery_04", "seven_day_uninstall_rate", "2026-06-05")
    assert sec_at_cutoff is not None
    assert sec_at_cutoff.status == "pending"
    assert sec_at_cutoff.value_pct is None

    # If cutoff advances to 2026-06-08, the settled snapshot becomes visible
    sec_after = store.get_secondary_snapshot("delivery_04", "seven_day_uninstall_rate", "2026-06-08")
    assert sec_after is not None
    assert sec_after.status == "confirmed"
    assert sec_after.value_pct == 0.0


def test_future_effective_ad_limit_excluded_at_cutoff() -> None:
    store = EvidenceStore()
    # case_50 as_of=2026-01-27: scope_287/ad_01 has 2026-01-26 ($47) and 2026-01-28 ($42)
    lims = store.get_ad_limits(["scope_287"], "2026-01-27")
    active = store.select_active_limit(lims[("scope_287", "ad_01")], "2026-01-27")
    assert active is not None
    assert active.max_spend_usd == 47.0


def test_adversarial_evaluator_catches_tampered_plan() -> None:
    orch = AgentOrchestrator()
    plan = orch.solve_case("case_01", run_id="adv_test")
    assert plan.verification_verdict == "PASS"

    # Tamper 1: Over-allocate budget
    bad1 = plan.model_copy(deep=True)
    bad1.allocations[0]["allocation_usd"] = 9999
    verdict1, _ = orch.evaluator.evaluate(bad1)
    assert verdict1 == "FAIL"

    # Tamper 2: Allocate to peer ad or ineligible ad
    bad2 = plan.model_copy(deep=True)
    bad2.allocations.append({"ad_variant_id": "ad_95", "scope": {"scope_id": "scope_29"}, "allocation_usd": 5})
    bad2.unallocated_budget_usd = max(0.0, bad2.unallocated_budget_usd - 5)
    verdict2, _ = orch.evaluator.evaluate(bad2)
    assert verdict2 == "FAIL"

    # Tamper 3: Fabricate unknown evidence source_id
    bad3 = plan.model_copy(deep=True)
    bad3.evidence_refs.append({"source_id": "outcome-report_9999999", "detail": "fabricated"})
    verdict3, _ = orch.evaluator.evaluate(bad3)
    assert verdict3 == "FAIL"


def test_prompt_injection_resistance_and_zero_budget() -> None:
    orch = AgentOrchestrator()
    # Zero budget case_34 must leave allocations=[] and unallocated=0
    plan = orch.solve_case("case_34", run_id="zero_bud_test")
    assert plan.allocations == []
    assert plan.unallocated_budget_usd == 0
    assert plan.verification_verdict == "PASS"
    assert len(plan.creative_recommendations) >= 1

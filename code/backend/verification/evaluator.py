"""Phase 10: Independent Evaluator (reconstructs facts from raw SQLite without trusting intermediate outputs)."""
from __future__ import annotations

from datetime import date, timedelta
import math
from typing import Any

from backend.agent.intent import compile_intent

from backend.evidence.engine import EvidenceStore
from backend.intelligence.creative import CreativeAnalyzer
from backend.intelligence.experiments import is_delivery_refill_contaminated
from backend.intelligence.finance import (
    aggregate_deliveries,
    check_secondary_limit,
    compute_cost_per_outcome,
    compute_net_value,
    project_block_outcomes,
)
from backend.schemas.models import DecisionPlan, MarketingRequest, VerificationCheck


def _close(actual: Any, expected: float | int | None) -> bool:
    if actual is None or expected is None:
        return actual is expected
    return isinstance(actual, (int, float)) and abs(actual - expected) <= 0.011


class IndependentEvaluator:
    """Independently audits a DecisionPlan from raw evidence retrieval through optimization and output contract."""

    def __init__(self, store: EvidenceStore, creative: CreativeAnalyzer) -> None:
        self.store = store
        self.creative = creative

    def evaluate(
        self, plan: DecisionPlan, *, request_override: MarketingRequest | None = None,
    ) -> tuple[str, list[VerificationCheck]]:
        checks: list[VerificationCheck] = []
        req = request_override or self.store.get_request(plan.case_id)[0]
        as_of = req.as_of
        policy = compile_intent(req)

        # 1. Budget reconciliation
        alloc_sum = round(sum(float(a.get("allocation_usd", 0.0)) for a in plan.allocations), 2)
        unalloc = round(float(plan.unallocated_budget_usd), 2)
        budget_ok = abs((alloc_sum + unalloc) - req.budget_usd) <= 0.02 and alloc_sum >= -1e-9 and unalloc >= -1e-9
        checks.append(
            VerificationCheck(
                check_name="budget_reconciliation",
                passed=budget_ok,
                severity="critical",
                detail=f"allocated={alloc_sum} + unallocated={unalloc} vs budget={req.budget_usd}",
            )
        )

        # 2. Scope eligibility, caps, ad_limits, creative clearance, and secondary guardrails for every allocation
        scopes = {s.scope_id: s for s in self.store.get_case_scopes(req.case_id)}
        scope_ids = list(scopes.keys())
        limits_map = self.store.get_ad_limits(scope_ids, as_of)
        deliveries = self.store.get_deliveries_for_scopes(scope_ids, as_of)
        ab_rows = self.store.get_ab_tests_for_deliveries([d.delivery_id for d in deliveries], as_of)
        ab_by_del: dict[str, list[dict[str, Any]]] = {}
        for abr in ab_rows:
            ab_by_del.setdefault(abr["delivery_id"], []).append(abr)
        dels_by_pair: dict[tuple[str, str], list[Any]] = {}
        for d in deliveries:
            dels_by_pair.setdefault((d.scope_id, d.ad_id), []).append(d)

        def _clean_dels(sid: str, aid: str) -> list[Any]:
            dlist = dels_by_pair.get((sid, aid), [])
            clean = [d for d in dlist if not is_delivery_refill_contaminated(ab_by_del.get(d.delivery_id, []))[0]]
            return clean

        scope_spend: dict[str, float] = {}
        ad_spend: dict[str, float] = {}
        alloc_valid = True
        alloc_errors: list[str] = []
        allocated_pairs = set()

        for a in plan.allocations:
            ad_id = a.get("ad_variant_id")
            sid = (a.get("scope") or {}).get("scope_id")
            amt = float(a.get("allocation_usd", 0.0))
            if not math.isfinite(amt) or amt <= 0 or (sid, ad_id) in allocated_pairs:
                alloc_valid = False
                alloc_errors.append(f"Invalid or duplicate allocation {amt} for {ad_id}/{sid}")
                continue
            allocated_pairs.add((sid, ad_id))
            sc = scopes.get(sid)
            if not sc or sc.eligible != 1 or (sc.max_spend_usd is not None and sc.max_spend_usd <= 0):
                alloc_valid = False
                alloc_errors.append(f"Ineligible or zero-cap scope {sid} for {req.case_id}")
                continue
            ad_obj = self.store.get_ad(ad_id or "")
            if not ad_obj or ad_obj.ad_source != "campaign" or ad_obj.campaign_id != req.campaign_id:
                alloc_valid = False
                alloc_errors.append(f"Ad {ad_id} is missing or non-campaign (peer)")
                continue

            scope_spend[sid] = scope_spend.get(sid, 0.0) + amt
            ad_spend[ad_id] = ad_spend.get(ad_id, 0.0) + amt

            # Active ad_limit check
            active_lim = self.store.select_active_limit(limits_map.get((sid, ad_id), []), as_of)
            if active_lim and (
                active_lim.remaining_capacity == 0
                or (active_lim.max_spend_usd is not None and amt > active_lim.max_spend_usd + 0.001)
            ):
                alloc_valid = False
                alloc_errors.append(f"{ad_id}/{sid} allocation {amt} exceeds active spend or capacity limit.")

            # Creative clearance check
            dlist = _clean_dels(sid, ad_id)
            vsegs = self.store.get_video_segments([d.delivery_id for d in dlist], as_of) if dlist else []
            cleared, c_reason = self.creative.check_creative_clearance(ad=ad_obj, limit=active_lim, video_segments=vsegs)
            if not cleared:
                alloc_valid = False
                alloc_errors.append(f"{ad_id}/{sid} failed creative clearance: {c_reason}")

            # Secondary guardrail check from raw DB (aggregating clean deliveries)
            if not dlist:
                alloc_valid = False
                alloc_errors.append(f"{ad_id}/{sid} has no qualifying comparable delivery at cutoff.")
            else:
                agg_items = []
                for d in dlist:
                    sec = self.store.get_secondary_snapshot(d.delivery_id, req.secondary_metric, as_of)
                    out = self.store.get_outcome_snapshot(d.delivery_id, req.success_event, as_of)
                    agg_items.append(
                        {
                            "spend_usd": d.spend_usd,
                            "qualifying_outcomes": out.count if out else None,
                            "sec_numerator": sec.numerator if sec else None,
                            "sec_denominator": sec.denominator if sec else None,
                        }
                    )
                agg = aggregate_deliveries(agg_items)
                if not agg["qualifying_outcomes"] or agg["spend_usd"] <= 0:
                    alloc_valid = False
                    alloc_errors.append(f"{ad_id}/{sid} funded without positive qualifying outcomes and measured spend.")
                numerator, denominator = agg["secondary_numerator"], agg["secondary_denominator"]
                sec_rate = numerator / denominator * 100 if numerator is not None and denominator else None
                if sec_rate is None:
                    alloc_valid = False
                    alloc_errors.append(f"{ad_id}/{sid} funded without confirmed secondary report at {as_of}")
                elif not check_secondary_limit(sec_rate, req.secondary_operator, req.secondary_limit_pct):
                    alloc_valid = False
                    alloc_errors.append(
                        f"{ad_id}/{sid} breaches {req.secondary_metric}: {sec_rate}% vs {req.secondary_operator} {req.secondary_limit_pct}%"
                    )

        for sid, tot in scope_spend.items():
            cap = scopes[sid].max_spend_usd
            if cap is not None and tot > cap + 0.02:
                alloc_valid = False
                alloc_errors.append(f"Scope {sid} total {tot} exceeds scope cap {cap}")

        for sc_rule in policy.shared_caps:
            sh_tot = sum(ad_spend.get(aid, 0.0) for aid in sc_rule.ad_ids)
            if sh_tot > sc_rule.cap_usd + 0.02:
                alloc_valid = False
                alloc_errors.append(f"Shared cap {sc_rule.ad_ids} exceeded: {sh_tot} > {sc_rule.cap_usd}")

        checks.append(
            VerificationCheck(
                check_name="allocation_eligibility_and_constraints",
                passed=alloc_valid,
                severity="critical",
                detail="All allocations obey scope, ad_limit, shared cap, creative clearance, and secondary guardrails."
                if alloc_valid
                else "; ".join(alloc_errors),
            )
        )

        # 3. Evidence provenance & strict cutoff verification (zero future leakage)
        leak_errors: list[str] = []
        valid_refs = True
        for ref in plan.evidence_refs:
            sid = ref.get("source_id", "")
            rec_info = self.store.get_record_by_id(sid)
            if rec_info is None:
                valid_refs = False
                leak_errors.append(f"Unknown source_id: {sid}")
                continue
            rec = rec_info["record"]
            if isinstance(rec, list):
                dates = [r.get("reported_on") for r in rec if r.get("reported_on")]
                if not any(d <= as_of for d in dates):
                    valid_refs = False
                    leak_errors.append(f"No published arm evidence for {sid} by {as_of}")
            elif isinstance(rec, dict):
                d_date = rec.get("delivery_date") or rec.get("reported_on")
                if d_date and d_date > as_of:
                    valid_refs = False
                    leak_errors.append(f"Future source {sid} ({d_date} > {as_of})")
                eff_date = rec.get("effective_on")
                if eff_date and eff_date > as_of:
                    valid_refs = False
                    leak_errors.append(f"Source {sid} is not effective at {as_of}")
                if rec.get("delivery_id") and self.store.get_delivery(rec["delivery_id"], as_of) is None:
                    valid_refs = False
                    leak_errors.append(f"Source {sid} belongs to an unavailable delivery.")
        checks.append(
            VerificationCheck(
                check_name="evidence_provenance_and_cutoff",
                passed=valid_refs and len(plan.evidence_refs) > 0,
                severity="critical",
                detail=f"{len(plan.evidence_refs)} evidence refs verified <= {as_of}." if valid_refs else "; ".join(leak_errors),
            )
        )

        # 4. Decision metrics arithmetic verification against raw SQLite
        metric_errs: list[str] = []
        reported_pairs = set()
        for dm in plan.decision_metrics:
            ad_id = dm.get("ad_variant_id")
            sid = (dm.get("scope") or {}).get("scope_id")
            dlist = _clean_dels(sid, ad_id)
            if not dlist or (sid, ad_id) in reported_pairs:
                metric_errs.append(f"{ad_id}/{sid} metric lacks a unique raw delivery group.")
                continue
            reported_pairs.add((sid, ad_id))
            agg_items = []
            for d in dlist:
                out = self.store.get_outcome_snapshot(d.delivery_id, req.success_event, as_of)
                sec = self.store.get_secondary_snapshot(d.delivery_id, req.secondary_metric, as_of)
                agg_items.append(
                    {
                        "spend_usd": d.spend_usd,
                        "qualifying_outcomes": out.count if out else None,
                        "sec_numerator": sec.numerator if sec else None,
                        "sec_denominator": sec.denominator if sec else None,
                    }
                )
            agg = aggregate_deliveries(agg_items)
            primary = dm.get("primary") or {}
            secondary = dm.get("secondary") or {}
            outcomes = agg["qualifying_outcomes"]
            spend = agg["spend_usd"]
            limit = self.store.select_active_limit(limits_map.get((sid, ad_id), []), as_of)
            terms = self.store.parse_limit_terms(limit)
            is_block = policy.is_discrete_block or policy.is_full_budget_alternative or terms.get("is_indivisible_block")
            block_price = limit.max_spend_usd if limit and limit.max_spend_usd is not None else req.budget_usd
            expected_primary = agg["cost_per_outcome"]
            if req.objective != "cost_per_outcome":
                projected = project_block_outcomes(block_price, spend, outcomes, policy.rounding_mode) if is_block else outcomes
                if req.objective == "max_confirmed_outcomes":
                    expected_primary = projected
                elif req.objective == "net_value":
                    contribution = terms.get("signed_contribution_usd")
                    if contribution is None:
                        contribution = policy.ad_contributions_usd.get(ad_id, req.outcome_value_usd)
                    expected_primary = compute_net_value(projected, contribution, policy.incentive_cost_usd, block_price if is_block else spend)
            if primary.get("name") != req.objective or not _close(primary.get("value"), expected_primary):
                metric_errs.append(f"{ad_id}/{sid} primary {primary.get('value')} != {expected_primary}")
            if is_block and req.objective != "cost_per_outcome" and expected_primary is not None and primary.get("status") != "projected":
                metric_errs.append(f"{ad_id}/{sid} block forecast was not labeled projected.")
            n, d = agg["secondary_numerator"], agg["secondary_denominator"]
            confirmed_rate = n / d * 100 if n is not None and d else None
            if (
                not _close(secondary.get("value"), agg["secondary_rate_pct"])
                or secondary.get("name") != req.secondary_metric
                or secondary.get("operator") != req.secondary_operator
                or not _close(secondary.get("limit"), req.secondary_limit_pct)
                or secondary.get("meets_limit") is not check_secondary_limit(confirmed_rate, req.secondary_operator, req.secondary_limit_pct)
            ):
                metric_errs.append(f"{ad_id}/{sid} secondary values, status or threshold disagree with supporting evidence.")
        if not allocated_pairs.issubset(reported_pairs):
            metric_errs.append("Funded placements are missing decision metrics.")
        metric_ok = not metric_errs
        checks.append(
            VerificationCheck(
                check_name="metric_recalculation",
                passed=metric_ok,
                severity="critical",
                detail="All primary & secondary metrics match raw DB recalculation." if metric_ok else "; ".join(metric_errs),
            )
        )

        # 5. Completed comparisons, cost and settlement checks.
        comp_errs: list[str] = []
        raw_comparisons: dict[str, dict[str, set[str]]] = {}
        for row in ab_rows:
            if self.store.get_delivery(row["delivery_id"], as_of):
                arms = raw_comparisons.setdefault(row["comparison_id"], {})
                arms.setdefault(row["arm_id"], set()).add(row["delivery_id"])
        analyzed = set()
        for comp in plan.comparisons:
            if comp.get("status") == "analyzed":
                comparison_id = comp.get("comparison_id")
                analyzed.add(comparison_id)
                raw = raw_comparisons.get(comparison_id, {})
                if len(raw) < 2 or set(comp.get("arms", [])) != raw.keys() or not comp.get("finding"):
                    comp_errs.append(f"{comparison_id} lacks valid comparative arms or findings.")
                    continue
                arms = comp.get("arm_results") or []
                if {r.get("arm_id") for r in arms} != raw.keys():
                    comp_errs.append(f"{comparison_id} lacks reconstructed results for all arms.")
                for arm in arms:
                    dids = set(arm.get("delivery_ids", []))
                    if not dids.issubset(raw.get(arm.get("arm_id"), set())):
                        comp_errs.append(f"{comparison_id} includes deliveries outside the recorded arm.")
                        continue
                    if arm.get("pooling") == "unverified":
                        continue
                    source_rows = [self.store.get_delivery(did, as_of) for did in dids]
                    snapshots = [self.store.get_outcome_snapshot(did, req.success_event, as_of) for did in dids]
                    counts = [o.count if o else None for o in snapshots]
                    expected_n = sum(counts) if counts and all(n is not None for n in counts) else None
                    expected_spend = sum(d.spend_usd for d in source_rows if d)
                    secondary = [self.store.get_secondary_snapshot(did, req.secondary_metric, as_of) for did in dids]
                    if secondary and all(x and x.value_pct is not None for x in secondary):
                        num = sum(x.numerator for x in secondary)
                        den = sum(x.denominator for x in secondary)
                        expected_pct = num / den * 100 if den else None
                    else:
                        expected_pct = None
                    if (
                        not _close(arm.get("qualifying_outcomes"), expected_n)
                        or not _close(arm.get("spend_usd"), expected_spend)
                        or not _close(arm.get("secondary_value_pct"), expected_pct)
                        or arm.get("meets_limit") is not check_secondary_limit(expected_pct, req.secondary_operator, req.secondary_limit_pct)
                    ):
                        comp_errs.append(f"{comparison_id}/{arm.get('arm_id')} arithmetic does not match raw reports.")
            elif comp.get("status") == "proposed":
                if comp.get("comparison_id") is not None or not comp.get("decision_rule") or len(comp.get("arms", [])) < 2:
                    comp_errs.append("Proposed test must have two arms and a decision rule.")
                if comp.get("estimated_cost_usd") is not None:
                    if not _close(comp.get("available_for_test_usd"), unalloc) or comp.get("fits_budget") is not (float(comp["estimated_cost_usd"]) <= unalloc + 1e-9):
                        comp_errs.append("Test cost or post-rollout balance is inconsistent.")
                if comp.get("result_date") and all(comp.get(k) is not None for k in (
                    "start_date", "min_recipients_per_arm", "daily_capacity_per_arm", "review_days",
                )):
                    days = math.ceil(comp["min_recipients_per_arm"] / comp["daily_capacity_per_arm"]) + comp["review_days"]
                    result_date = (date.fromisoformat(comp["start_date"]) + timedelta(days=days)).isoformat()
                    if comp["result_date"] != result_date:
                        comp_errs.append("Test result date excludes part of delivery or reporting time.")
                    if comp.get("test_deadline") and comp.get("fits_deadline") is not (result_date <= comp["test_deadline"]):
                        comp_errs.append("Test deadline verdict is inconsistent with the computed result date.")
            else:
                comp_errs.append("Unknown comparison status.")
        if any(len(arms) >= 2 and cid not in analyzed for cid, arms in raw_comparisons.items()):
            comp_errs.append("A completed relevant comparison was omitted.")
        checks.append(VerificationCheck(
            check_name="comparison_and_test_feasibility",
            passed=not comp_errs,
            severity="critical",
            detail="Published arms, reported counts and available test cost/timing checked." if not comp_errs else "; ".join(comp_errs),
        ))

        # 6. Output contract & rationale presence
        contract_ok = (
            isinstance(plan.allocations, list)
            and isinstance(plan.decision_metrics, list)
            and isinstance(plan.creative_recommendations, list)
            and isinstance(plan.comparisons, list)
            and isinstance(plan.evidence_refs, list)
            and all(
                isinstance(record, dict)
                for records in (plan.allocations, plan.decision_metrics, plan.creative_recommendations, plan.comparisons, plan.evidence_refs)
                for record in records
            )
            and bool((plan.rationale or "").strip())
        )
        checks.append(
            VerificationCheck(
                check_name="output_contract_compliance",
                passed=contract_ok,
                severity="critical",
                detail="JSON array types and non-empty rationale verified." if contract_ok else "Output contract violation.",
            )
        )

        all_passed = all(c.passed for c in checks if c.severity == "critical")
        verdict = "PASS" if all_passed else "FAIL"
        return verdict, checks

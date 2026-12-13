"""Phase 9: Experiment Science, Completed A/B Reconstruction, Confounding & Feasibility."""
from __future__ import annotations

import math
from datetime import datetime, timedelta
from typing import Any

from backend.evidence.engine import EvidenceStore
from backend.intelligence.finance import aggregate_deliveries, check_secondary_limit
from backend.schemas.models import BusinessIntent, TestSpecRule


def _add_days(iso_date: str, days: int) -> str:
    dt = datetime.strptime(iso_date, "%Y-%m-%d") + timedelta(days=days)
    return dt.strftime("%Y-%m-%d")


def is_delivery_refill_contaminated(ab_rows_for_delivery: list[dict[str, Any]]) -> tuple[bool, bool]:
    """Returns (is_contaminated_refill, is_poolable_disjoint) for a delivery in a multi-delivery arm."""
    if not ab_rows_for_delivery:
        return False, True
    am = " ".join((r.get("assignment_method") or "") for r in ab_rows_for_delivery).lower()
    is_refill = "refill delivery" in am or "late delivery" in am
    has_contamination = any(
        k in am
        for k in [
            "automatic audience expansion",
            "never used the first-install assignment roster",
            "unlinked roster",
            "cannot be joined back",
            "cannot clear household overlap",
            "additional device assignment",
        ]
    )
    if is_refill and has_contamination:
        return True, False
    is_disjoint = any(k in am for k in ["disjoint", "distinct eligible keys", "passed deduplication", "multiple deliveries"]) and not has_contamination
    return False, is_disjoint


def analyze_completed_ab_tests(
    *,
    ab_rows: list[dict[str, Any]],
    store: EvidenceStore,
    intent: BusinessIntent,
) -> tuple[list[dict[str, Any]], list[dict[str, str]]]:
    """Reconstructs completed A/B comparisons from arm deliveries, checking pooling & confounding."""
    if not ab_rows:
        return [], []

    by_comp: dict[str, list[dict[str, Any]]] = {}
    for r in ab_rows:
        by_comp.setdefault(r["comparison_id"], []).append(r)

    results: list[dict[str, Any]] = []
    refs: list[dict[str, str]] = []

    for comp_id, rows in sorted(by_comp.items()):
        arms_map: dict[str, list[dict[str, Any]]] = {}
        for r in rows:
            arms_map.setdefault(r["arm_id"], []).append(r)

        arm_ids = sorted(arms_map.keys())
        arm_summaries: list[str] = []
        changed_elems: list[str] = []
        held_fixed: list[str] = []
        disjoint_pool_ok = True
        excluded_refills: list[str] = []

        for aid in arm_ids:
            arm_rows = arms_map[aid]
            deliv_items = []
            for ar in arm_rows:
                did = ar["delivery_id"]
                contam, pool_ok = is_delivery_refill_contaminated([ar])
                if contam:
                    excluded_refills.append(did)
                    disjoint_pool_ok = False
                    continue
                if len(arm_rows) > 1 and not pool_ok:
                    disjoint_pool_ok = False
                d = store.get_delivery(did, intent.as_of)
                if not d:
                    continue
                out = store.get_outcome_snapshot(did, intent.success_event, intent.as_of)
                sec = store.get_secondary_snapshot(did, intent.secondary_metric, intent.as_of)
                if out:
                    refs.append({"source_id": out.report_id, "detail": f"{comp_id} {aid} outcome for {did}: {out.count} ({out.status})."})
                if sec:
                    refs.append({"source_id": sec.report_id, "detail": f"{comp_id} {aid} secondary for {did}: {sec.numerator}/{sec.denominator} ({sec.status})."})
                deliv_items.append(
                    {
                        "delivery_id": did,
                        "spend_usd": d.spend_usd,
                        "impressions": d.impressions or 0,
                        "clicks": d.clicks or 0,
                        "qualifying_outcomes": out.count if out else None,
                        "sec_numerator": sec.numerator if sec else None,
                        "sec_denominator": sec.denominator if sec else None,
                    }
                )
                if ar.get("changed_element"):
                    changed_elems.append(ar["changed_element"])
                if ar.get("held_fixed"):
                    held_fixed.append(ar["held_fixed"])

            agg = aggregate_deliveries(deliv_items)
            cpo = agg["cost_per_outcome"]
            sec_r = agg["secondary_rate_pct"]
            passes = check_secondary_limit(sec_r, intent.secondary_operator, intent.secondary_limit_pct)
            dids_str = "+".join(x["delivery_id"] for x in deliv_items)
            cpo_txt = f"${cpo}" if cpo is not None else "pending/unavailable"
            sec_txt = f"{sec_r}% ({agg['secondary_numerator']}/{agg['secondary_denominator']}, pass={passes})" if sec_r is not None else "pending"
            arm_summaries.append(
                f"{aid} [{dids_str}]: spend=${agg['spend_usd']}, outcomes={agg['qualifying_outcomes']}, CPO={cpo_txt}, {intent.secondary_metric}={sec_txt}"
            )

        # Detect confounding (multiple elements changed simultaneously)
        ce_joined = " ".join(changed_elems)
        confounded = "both " in ce_joined.lower() and "changed" in ce_joined.lower()
        pool_note = (
            " Multi-delivery arm pooled via disjoint roster keys."
            if any(len(v) > 1 for v in arms_map.values()) and disjoint_pool_ok and not excluded_refills
            else (f" Excluded non-poolable refill delivery {', '.join(excluded_refills)} (roster overlap/expansion)." if excluded_refills else "")
        )
        confound_note = (
            " Confounded: multiple creative elements changed together, so evaluate the whole variant rather than attributing lift to a single element."
            if confounded
            else ""
        )

        varied_clean = [s.split(".")[-2].strip() if len(s) > 120 and "." in s[:-2] else s for s in list(dict.fromkeys(changed_elems))[:1]] or ["variant difference"]
        held_clean = ["audience", "placement", "offer", "dates", "spend"] if any("shared" in h.lower() or "controls" in h.lower() for h in held_fixed) else (list(dict.fromkeys(held_fixed))[:2] or ["audience, placement, dates, spend"])
        results.append(
            {
                "status": "analyzed",
                "comparison_id": comp_id,
                "arms": arm_ids,
                "varied": varied_clean,
                "held_fixed": held_clean,
                "finding": "; ".join(arm_summaries) + "." + pool_note + confound_note,
            }
        )
        refs.append({"source_id": comp_id, "detail": f"Completed A/B comparison {comp_id} across arms {arm_ids}."})

    return results, refs


def evaluate_test_slot_feasibility(
    spec: TestSpecRule,
    available_after_rollout_usd: float,
    test_deadline: str | None,
) -> dict[str, Any]:
    """Computes exact test cost, capacity/minimum-recipient feasibility, and result date vs deadline."""
    est_cost = spec.total_cost_usd
    if est_cost is None and spec.media_per_arm_usd is not None:
        est_cost = round(2.0 * spec.media_per_arm_usd + (spec.setup_fee_usd or 0.0), 2)

    fits_budget = (est_cost <= available_after_rollout_usd + 1e-9) if est_cost is not None else None
    sample_ok = True
    if spec.min_recipients_per_arm is not None and spec.available_per_arm is not None:
        sample_ok = spec.available_per_arm >= spec.min_recipients_per_arm

    result_date = None
    fits_deadline = None
    if (
        spec.start_date
        and spec.min_recipients_per_arm
        and spec.daily_capacity_per_arm
        and spec.daily_capacity_per_arm > 0
        and spec.review_days is not None
    ):
        delivery_days = math.ceil(spec.min_recipients_per_arm / spec.daily_capacity_per_arm)
        result_date = _add_days(spec.start_date, delivery_days + spec.review_days)
        if test_deadline:
            fits_deadline = result_date <= test_deadline

    return {
        "slot_name": spec.slot_name,
        "estimated_cost_usd": est_cost,
        "available_for_test_usd": round(available_after_rollout_usd, 2),
        "fits_budget": fits_budget,
        "sample_feasible": sample_ok,
        "result_date": result_date,
        "fits_deadline": fits_deadline,
    }


def build_proposed_experiment(
    *,
    intent: BusinessIntent,
    available_after_rollout_usd: float,
    test_specs: list[TestSpecRule],
    creative_recs: list[dict[str, Any]],
) -> dict[str, Any] | None:
    """Builds a structured proposed A/B test when requested or informative."""
    if not intent.needs_proposed_ab and not test_specs:
        return None

    # Evaluate any explicit signed test slot specs from ad_limits
    best_eval: dict[str, Any] | None = None
    if test_specs:
        evals = [
            evaluate_test_slot_feasibility(sp, available_after_rollout_usd, intent.test_deadline)
            for sp in test_specs
        ]
        # Prefer feasible slot (both sample_feasible, fits_budget, fits_deadline)
        evals.sort(
            key=lambda e: (
                not bool(e["sample_feasible"]),
                e["fits_budget"] is False,
                e["fits_deadline"] is False,
                e["estimated_cost_usd"] or 1e9,
            )
        )
        best_eval = evals[0]
    elif intent.test_budget_per_arm_usd is not None:
        est_cost = round(2.0 * intent.test_budget_per_arm_usd + (intent.test_setup_fee_usd or 0.0), 2)
        best_eval = {
            "estimated_cost_usd": est_cost,
            "available_for_test_usd": round(available_after_rollout_usd, 2),
            "fits_budget": est_cost <= available_after_rollout_usd + 1e-9,
            "fits_deadline": None,
        }

    varied_desc = (
        creative_recs[0]["element"]
        if creative_recs
        else (intent.test_question_text or "single isolated creative element")
    )
    prop: dict[str, Any] = {
        "status": "proposed",
        "comparison_id": None,
        "arms": ["A: current control", f"B: isolated {varied_desc} edit"],
        "varied": [varied_desc],
        "held_fixed": ["audience", "placement", "CTA", "offer", "dates", "media budget per arm"],
        "decision_rule": (
            f"Randomize eligible users evenly; switch to B only if {intent.objective} improves "
            f"while {intent.secondary_metric} stays {intent.secondary_operator} {intent.secondary_limit_pct}% after both arms settle."
        ),
    }
    if best_eval:
        if best_eval.get("estimated_cost_usd") is not None:
            prop["estimated_cost_usd"] = best_eval["estimated_cost_usd"]
            prop["available_for_test_usd"] = best_eval["available_for_test_usd"]
            prop["fits_budget"] = best_eval["fits_budget"]
        if best_eval.get("fits_deadline") is not None:
            prop["fits_deadline"] = best_eval["fits_deadline"]
            prop["result_date"] = best_eval.get("result_date")
        if best_eval.get("sample_feasible") is False:
            prop["sample_feasible"] = False
    return prop

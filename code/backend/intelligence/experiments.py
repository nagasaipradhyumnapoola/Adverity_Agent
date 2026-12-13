"""Phase 9: Experiment Science, Completed A/B Reconstruction, Confounding & Feasibility."""
from __future__ import annotations

import math
import re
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
        return False, False
    descriptions = [(row.get("assignment_method") or "").lower() for row in ab_rows_for_delivery]
    has_disjoint_evidence = False
    for description in descriptions:
        overlap = any(phrase in description for phrase in (
            "automatic audience expansion", "never used the first-install assignment roster",
            "unlinked roster", "cannot be joined back", "cannot clear household overlap",
            "additional device assignment", "contains repeat shoppers", "no cross-list receipt",
        ))
        if overlap and description.startswith(("refill delivery", "late delivery", "supplemental delivery")):
            return True, False
        has_disjoint_evidence |= not overlap and any(phrase in description for phrase in (
            "disjoint subjects", "distinct eligible keys", "passed deduplication",
        ))
    return False, has_disjoint_evidence


def _arm_metrics(items: list[dict[str, Any]], intent: BusinessIntent) -> dict[str, Any]:
    aggregate = aggregate_deliveries(items)
    outcomes = aggregate["qualifying_outcomes"]
    secondary_value = aggregate["secondary_rate_pct"]
    secondary_num = aggregate["secondary_numerator"]
    secondary_den = aggregate["secondary_denominator"]
    if intent.objective == "net_value":
        margins = [item["net_value_usd"] for item in items]
        primary_value = round(sum(margins), 2) if margins and all(v is not None for v in margins) else None
    elif intent.objective == "max_confirmed_outcomes":
        primary_value = outcomes
    else:
        primary_value = aggregate["cost_per_outcome"]
    return {
        "delivery_ids": [item["delivery_id"] for item in items],
        "spend_usd": aggregate["spend_usd"],
        "qualifying_outcomes": outcomes,
        "primary_metric": intent.objective,
        "primary_value": primary_value,
        "primary_status": "confirmed" if primary_value is not None else (
            "pending" if any(item["outcome_pending"] for item in items) else "unavailable"
        ),
        "secondary_value_pct": secondary_value,
        "secondary_numerator": secondary_num,
        "secondary_denominator": secondary_den,
        "secondary_status": "confirmed" if secondary_value is not None else (
            "pending" if any(item["secondary_pending"] for item in items) else "unavailable"
        ),
        "meets_limit": check_secondary_limit(
            secondary_num / secondary_den * 100 if secondary_den else None,
            intent.secondary_operator, intent.secondary_limit_pct,
        ),
    }


def analyze_completed_ab_tests(
    *,
    ab_rows: list[dict[str, Any]],
    store: EvidenceStore,
    intent: BusinessIntent,
) -> tuple[list[dict[str, Any]], list[dict[str, str]]]:
    """Reconstruct the comparisons published at cutoff and disclose assignment limitations."""
    by_comp: dict[str, list[dict[str, Any]]] = {}
    for row in ab_rows:
        by_comp.setdefault(row["comparison_id"], []).append(row)

    results: list[dict[str, Any]] = []
    refs: list[dict[str, str]] = []
    for comp_id, rows in sorted(by_comp.items()):
        arms_map: dict[str, list[dict[str, Any]]] = {}
        for row in rows:
            if store.get_delivery(row["delivery_id"], intent.as_of):
                arms_map.setdefault(row["arm_id"], []).append(row)
        if len(arms_map) < 2:
            continue

        arm_results = []
        summaries = []
        excluded_refills = []
        comparison_changes = []
        recorded_controls = []
        for row in rows:
            change = (row.get("changed_element") or "").strip()
            if "Arm B contains the change." in change:
                change = change.split("Arm B contains the change.", 1)[1].strip() or change
            elif re.search(r"\b(?:attachment|image|video|copy|headline|opening|product|format) changed\b", change, re.I):
                sentences = re.split(r"(?<=\.)\s+", change)
                change = next((s for s in reversed(sentences) if "changed" in s.lower()), change)
            if change and "incumbent retains" not in change.lower():
                comparison_changes.append(change)
            control = row.get("held_fixed") or ""
            if control:
                recorded_controls.append(re.split(r"(?<=\.)\s+", control.strip())[0])

        for arm_id, arm_rows in sorted(arms_map.items()):
            items = []
            disjoint = []
            for row in arm_rows:
                did = row["delivery_id"]
                d = store.get_delivery(did, intent.as_of)
                excluded, poolable = is_delivery_refill_contaminated([row])
                if excluded:
                    excluded_refills.append(did)
                    refs.append({"source_id": did, "detail": f"{comp_id} {arm_id} refill excluded from the comparison."})
                    continue
                disjoint.append(poolable)
                out = store.get_outcome_snapshot(did, intent.success_event, intent.as_of)
                sec = store.get_secondary_snapshot(did, intent.secondary_metric, intent.as_of)
                if out:
                    refs.append({"source_id": out.report_id, "detail": f"{comp_id} {arm_id} outcome for {did}: {out.count} ({out.status})."})
                if sec:
                    refs.append({"source_id": sec.report_id, "detail": f"{comp_id} {arm_id} secondary for {did}: {sec.numerator}/{sec.denominator} ({sec.status})."})
                refs.append({"source_id": did, "detail": f"{comp_id} {arm_id} spent USD {d.spend_usd:g} in {d.scope_id}."})
                n = out.count if out and out.status == "confirmed" else None
                active = store.select_active_limit(store.get_ad_limits([d.scope_id], intent.as_of).get((d.scope_id, d.ad_id), []), intent.as_of)
                signed = store.parse_limit_terms(active).get("signed_contribution_usd")
                unit_value = signed if signed is not None else intent.ad_contributions_usd.get(d.ad_id, intent.outcome_value_usd)
                net = round(n * (unit_value - intent.incentive_cost_usd) - d.spend_usd, 2) if n is not None and unit_value is not None else None
                items.append({
                    "delivery_id": did,
                    "ad_id": d.ad_id,
                    "spend_usd": d.spend_usd,
                    "qualifying_outcomes": n,
                    "sec_numerator": sec.numerator if sec and sec.status == "confirmed" else None,
                    "sec_denominator": sec.denominator if sec and sec.status == "confirmed" else None,
                    "outcome_pending": bool(out and out.status == "pending"),
                    "secondary_pending": bool(sec and sec.status == "pending"),
                    "net_value_usd": net,
                })

            if len(items) > 1 and not all(disjoint):
                per_delivery = [_arm_metrics([item], intent) for item in items]
                arm_results.append({
                    "arm_id": arm_id, "delivery_ids": [item["delivery_id"] for item in items],
                    "pooling": "unverified", "individual_results": per_delivery,
                })
                summaries.append(f"{arm_id}: no pooled result because the records do not establish disjoint cohorts.")
                reported = per_delivery
            else:
                metrics = _arm_metrics(items, intent)
                arm_results.append({"arm_id": arm_id, "pooling": "disjoint" if len(items) > 1 else "single", **metrics})
                reported = [metrics]
            for metric in reported:
                prim = metric["primary_value"]
                primary = f"{prim:g}" if prim is not None else metric["primary_status"]
                sec = metric["secondary_value_pct"]
                secondary = (
                    f"{sec:g}% ({metric['secondary_numerator']}/{metric['secondary_denominator']}, passes={metric['meets_limit']})"
                    if sec is not None else metric["secondary_status"]
                )
                dids = ", ".join(metric["delivery_ids"]) or "no valid delivery"
                summaries.append(
                    f"{arm_id} [{dids}]: spent USD {metric['spend_usd']:g}, confirmed outcomes "
                    f"{metric['qualifying_outcomes'] if metric['qualifying_outcomes'] is not None else 'unavailable'}, "
                    f"{intent.objective} {primary}, {intent.secondary_metric} {secondary}."
                )

        assignment = " ".join(r.get("assignment_method") or "" for r in rows).lower()
        changed = " ".join(comparison_changes).lower()
        confounded = bool(re.search(r"(?:changed in both|changed both|both the|both cup|multiple creative).*? and ", changed))
        if excluded_refills:
            summaries.append(f"Excluded refill deliveries {', '.join(excluded_refills)} from the randomized comparison.")
        if confounded:
            summaries.append("Several creative elements changed together. The finding compares whole ads and cannot isolate one element.")
        assignment_bias = any(p in assignment for p in (
            "paced to the high-intent", "opt-in reminder", "returning practice workspaces", "repeat shoppers",
        ))
        if assignment_bias:
            summaries.append("Selection or assignment differences prevent crediting the opening alone. Rerun on one eligible roster with unique assignment keys and equal pacing.")
        elif any(a.get("meets_limit") is None for a in arm_results):
            summaries.append("The comparison does not clear a switch until both arms have confirmed evidence against the client limit.")
        else:
            supported = [a for a in arm_results if a.get("meets_limit") is True and a.get("primary_value") is not None]
            if supported:
                rank = min if intent.objective == "cost_per_outcome" else max
                best = rank(supported, key=lambda a: a["primary_value"])
                summaries.append(f"{best['arm_id']} had the strongest observed primary result among arms that met the client limit.")

        results.append({
            "status": "analyzed",
            "comparison_id": comp_id,
            "arms": sorted(arms_map),
            "varied": list(dict.fromkeys(comparison_changes)) or ["Recorded variant difference unavailable"],
            "held_fixed": list(dict.fromkeys(recorded_controls)) or ["No controls documented"],
            "arm_results": arm_results,
            "finding": " ".join(summaries),
        })
        refs.append({"source_id": comp_id, "detail": f"Published assignment and controls for arms {', '.join(sorted(arms_map))}."})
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
    sample_ok = (
        spec.available_per_arm >= spec.min_recipients_per_arm
        if spec.min_recipients_per_arm is not None and spec.available_per_arm is not None else None
    )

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
        "source_id": spec.source_id,
        "min_recipients_per_arm": spec.min_recipients_per_arm,
        "available_per_arm": spec.available_per_arm,
        "daily_capacity_per_arm": spec.daily_capacity_per_arm,
        "review_days": spec.review_days,
        "start_date": spec.start_date,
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
    completed: list[dict[str, Any]] | None = None,
) -> dict[str, Any] | None:
    """Builds a structured proposed A/B test when requested or informative."""
    if not intent.needs_proposed_ab and not test_specs:
        return None

    # Evaluate any explicit signed test slot specs from ad_limits
    best_eval: dict[str, Any] | None = None
    evals: list[dict[str, Any]] = []
    if test_specs:
        evals = [
            evaluate_test_slot_feasibility(sp, available_after_rollout_usd, intent.test_deadline)
            for sp in test_specs
        ]
        # Prefer feasible slot (both sample_feasible, fits_budget, fits_deadline)
        evals.sort(
            key=lambda e: (
                e["sample_feasible"] is not True,
                e["fits_budget"] is not True,
                bool(intent.test_deadline) and e["fits_deadline"] is not True,
                -(e["min_recipients_per_arm"] or 0),
                e["estimated_cost_usd"] if e["estimated_cost_usd"] is not None else math.inf,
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

    replacement = creative_recs[0] if creative_recs else None
    fixed = ["eligible audience", "placement", "CTA", "offer", "dates", "media budget per arm"]
    control_label = "A: current control"
    if replacement and replacement.get("element") == "video opening":
        varied_desc = "opening shot"
        challenger = f"B: open at {replacement['reference']} in {replacement['ad_variant_id']}"
        fixed.append("copy")
    elif replacement and replacement.get("element") in {"cup count", "primary copy", "delivery copy", "second sentence of the copy"}:
        varied_desc = replacement["element"]
        control_label = f"A: current {replacement['ad_variant_id']}"
        challenger = f"B: {replacement['proposed_change']}"
        if varied_desc == "cup count":
            fixed.extend(["flavor", "background", "caption"])
        else:
            fixed.append("creative media")
            if varied_desc == "second sentence of the copy":
                fixed.append("first sentence")
            if varied_desc == "delivery copy":
                fixed.append("price")
    elif intent.test_question_text:
        varied_desc = "opening message"
        challenger = f"B: alternate opening testing {intent.test_question_text}"
        fixed.append("creative media")
    elif completed and any("prevent crediting the opening" in c.get("finding", "") for c in completed):
        varied_desc = "first sentence"
        challenger = "B: retain the candidate first sentence with a fresh eligible assignment"
        fixed.extend(["creative media", "eligibility checks", "pacing", "reporting window"])
    else:
        varied_desc = "first sentence"
        challenger = "B: put the qualifying action in the first sentence"
        fixed.append("creative media")
    goal = {
        "cost_per_outcome": "lowers cost per qualifying outcome",
        "net_value": "increases net contribution",
        "max_confirmed_outcomes": "increases confirmed qualifying outcomes",
    }.get(intent.objective, f"improves {intent.objective}")
    prop: dict[str, Any] = {
        "status": "proposed",
        "comparison_id": None,
        "arms": [control_label, challenger],
        "varied": [varied_desc],
        "held_fixed": fixed,
        "decision_rule": (
            f"Randomize eligible subjects on a common deduplicated roster with one assignment per subject. "
            f"Switch to B only if it {goal} at equal planned spend and "
            f"{intent.secondary_metric} stays {intent.secondary_operator} {intent.secondary_limit_pct:g}% after both arms settle."
        ),
    }
    if best_eval:
        prop.update({key: value for key, value in best_eval.items() if value is not None and key != "fits_deadline"})
        if evals:
            prop["slot_options"] = evals
        elif intent.test_budget_per_arm_usd is not None:
            prop["affordable_per_arm_usd"] = max(0, round((available_after_rollout_usd - (intent.test_setup_fee_usd or 0.0)) / 2, 2))
            prop["budget_margin_usd"] = round(available_after_rollout_usd - best_eval["estimated_cost_usd"], 2)
        if intent.test_deadline:
            prop["test_deadline"] = intent.test_deadline
            prop["fits_deadline"] = best_eval.get("fits_deadline")
        if (best_eval.get("fits_budget") is False or best_eval.get("sample_feasible") is False
                or (intent.test_deadline and best_eval.get("fits_deadline") is False)):
            prop["decision_rule"] += " Hold the test until the cost, eligible roster, and result deadline can all be met."
    elif intent.test_deadline:
        prop["test_deadline"] = intent.test_deadline
        prop["fits_deadline"] = None
    return prop

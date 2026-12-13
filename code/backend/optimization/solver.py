"""Phase 7: Constraint-Aware Mathematical Capital Allocation Engine."""
from __future__ import annotations

import itertools
from typing import Any

import numpy as np
from scipy.optimize import LinearConstraint, milp

from backend.intelligence.finance import compute_net_value, project_block_outcomes
from backend.schemas.models import BusinessIntent, CandidateEvaluation


def _clean_amount(val: float) -> int | float:
    r = round(val, 2)
    if abs(r - round(r)) < 1e-6:
        return int(round(r))
    return r


def solve_allocation(
    candidates: list[CandidateEvaluation],
    intent: BusinessIntent,
    override_budget_usd: float | None = None,
) -> dict[str, Any]:
    """Solves continuous LP or discrete MILP/exact allocation under all active constraints."""
    budget = intent.budget_usd if override_budget_usd is None else override_budget_usd
    if budget <= 0:
        return {
            "allocations": [],
            "unallocated_budget_usd": 0,
            "binding_constraints": ["Zero rollout budget (analytical/test-only request)."],
            "solver_method": "zero_budget",
            "projected_outcomes": 0,
            "projected_net_value_usd": 0.0,
        }

    eligible = [c for c in candidates if c.eligible_for_funding]
    if not eligible:
        return {
            "allocations": [],
            "unallocated_budget_usd": _clean_amount(budget),
            "binding_constraints": ["No candidate passed eligibility, temporal maturity, creative clearance, and secondary guardrails."],
            "solver_method": "no_eligible_candidates",
            "projected_outcomes": 0,
            "projected_net_value_usd": 0.0,
        }

    # Check if this case uses discrete / indivisible blocks
    use_discrete = intent.is_discrete_block or intent.is_full_budget_alternative or any(
        c.is_indivisible_block for c in eligible
    )
    if use_discrete:
        return _solve_discrete_blocks(eligible, intent, budget)

    return _solve_continuous_lp(eligible, intent, budget)


def _solve_discrete_blocks(
    eligible: list[CandidateEvaluation],
    intent: BusinessIntent,
    budget: float,
) -> dict[str, Any]:
    """Exact discrete selection (and MILP fallback) for indivisible blocks / full-budget alternatives."""
    options: list[dict[str, Any]] = []
    for c in eligible:
        price = c.block_price_usd if c.block_price_usd is not None else (
            c.effective_ad_cap_usd if c.effective_ad_cap_usd is not None else budget
        )
        if price <= 0 or price > budget + 1e-9:
            continue
        if price > c.scope_cap_usd + 1e-9:
            continue
        proj_out = project_block_outcomes(
            price, c.spend_usd, c.qualifying_outcomes, rounding=intent.rounding_mode
        )
        if proj_out is None:
            continue
        if intent.objective == "net_value":
            unit_val = (
                c.signed_contribution_per_outcome_usd
                if c.signed_contribution_per_outcome_usd is not None
                else intent.outcome_value_usd
            )
            if unit_val is None:
                continue
            proj_nv = compute_net_value(proj_out, unit_val, intent.incentive_cost_usd, price)
            if proj_nv is None or proj_nv <= 0:
                continue
            score = proj_nv
        else:
            if proj_out <= 0:
                continue
            proj_nv = None
            score = float(proj_out)
        options.append(
            {
                "candidate": c,
                "price": price,
                "projected_outcomes": proj_out,
                "projected_net_value": proj_nv,
                "score": score,
            }
        )

    if not options:
        return {
            "allocations": [],
            "unallocated_budget_usd": _clean_amount(budget),
            "binding_constraints": ["No discrete block fits budget with positive justified value."],
            "solver_method": "discrete_exact",
            "projected_outcomes": 0,
            "projected_net_value_usd": 0.0,
        }

    # Exact subset search (if <= 18 options) or MILP
    best_subset: list[dict[str, Any]] = []
    best_score = -1e18
    max_k = 1 if (intent.max_one_block or intent.is_full_budget_alternative) else len(options)

    for k in range(1, max_k + 1):
        for comb in itertools.combinations(options, k):
            tot_price = sum(o["price"] for o in comb)
            if tot_price > budget + 1e-9:
                continue
            # Check per-scope cap
            scope_totals: dict[str, float] = {}
            valid = True
            for o in comb:
                sid = o["candidate"].scope_id
                scope_totals[sid] = scope_totals.get(sid, 0.0) + o["price"]
                if scope_totals[sid] > o["candidate"].scope_cap_usd + 1e-9:
                    valid = False
                    break
            if not valid:
                continue
            # Check shared caps
            for sc in intent.shared_caps:
                sh_tot = sum(o["price"] for o in comb if o["candidate"].ad_variant_id in sc.ad_ids)
                if sh_tot > sc.cap_usd + 1e-9:
                    valid = False
                    break
            if not valid:
                continue
            sc_val = sum(o["score"] for o in comb)
            if sc_val > best_score + 1e-9 or (
                abs(sc_val - best_score) <= 1e-9 and tot_price < sum(b["price"] for b in best_subset)
            ):
                best_score = sc_val
                best_subset = list(comb)

    allocs = [
        {
            "ad_variant_id": o["candidate"].ad_variant_id,
            "scope": {"scope_id": o["candidate"].scope_id},
            "allocation_usd": _clean_amount(o["price"]),
        }
        for o in best_subset
    ]
    spent = sum(o["price"] for o in best_subset)
    unalloc = _clean_amount(max(0.0, budget - spent))
    return {
        "allocations": allocs,
        "unallocated_budget_usd": unalloc,
        "binding_constraints": [
            f"Discrete block selection (max_one={max_k == 1}); spent ${_clean_amount(spent)} of ${_clean_amount(budget)}."
        ],
        "solver_method": "discrete_exact",
        "projected_outcomes": sum(o["projected_outcomes"] for o in best_subset),
        "projected_net_value_usd": round(
            sum(o["projected_net_value"] or 0.0 for o in best_subset), 2
        ),
    }


def _solve_continuous_lp(
    eligible: list[CandidateEvaluation],
    intent: BusinessIntent,
    budget: float,
) -> dict[str, Any]:
    """Deterministic LP / MILP continuous capital allocation with exact tie-breaking."""
    scored: list[tuple[CandidateEvaluation, float, float]] = []
    for c in eligible:
        if c.spend_usd <= 0 or c.qualifying_outcomes is None or c.qualifying_outcomes <= 0:
            continue
        if intent.objective == "net_value":
            unit_val = (
                c.signed_contribution_per_outcome_usd
                if c.signed_contribution_per_outcome_usd is not None
                else intent.outcome_value_usd
            )
            nv = compute_net_value(c.qualifying_outcomes, unit_val, intent.incentive_cost_usd, c.spend_usd)
            if nv is None or nv <= 0:
                continue
            rate = nv / c.spend_usd
        else:
            # Both cost_per_outcome minimization and max_confirmed_outcomes maximize outcomes per dollar
            rate = c.qualifying_outcomes / c.spend_usd
        max_cap = c.scope_cap_usd
        if c.effective_ad_cap_usd is not None:
            max_cap = min(max_cap, c.effective_ad_cap_usd)
        if max_cap > 0:
            scored.append((c, rate, max_cap))

    if not scored:
        return {
            "allocations": [],
            "unallocated_budget_usd": _clean_amount(budget),
            "binding_constraints": ["No eligible candidate has positive outcomes/value per dollar."],
            "solver_method": "lp_empty",
            "projected_outcomes": 0,
            "projected_net_value_usd": 0.0,
        }

    # Sort deterministically: highest efficiency rate first; tie-break by lower secondary risk, higher outcomes
    scored.sort(
        key=lambda item: (
            -round(item[1], 8),
            (item[0].secondary.value or 0.0) if intent.secondary_operator in ("<=", "<") else -(item[0].secondary.value or 0.0),
            -(item[0].qualifying_outcomes or 0),
            item[0].scope_id,
            item[0].ad_variant_id,
        )
    )

    n = len(scored)
    # Build MILP/LP using scipy.optimize.milp (integrality=0 for continuous LP)
    # Slight deterministic perturbation (1e-9 * (n - idx)) guarantees exact tie-break priority
    obj_coeffs = np.array([-(item[1] + 1e-9 * (n - idx)) for idx, item in enumerate(scored)], dtype=float)
    ub = np.array([item[2] for item in scored], dtype=float)
    lb = np.zeros(n, dtype=float)

    rows_a = []
    ubs_a = []
    # 1. Total budget
    rows_a.append(np.ones(n, dtype=float))
    ubs_a.append(budget)
    # 2. Scope caps
    scope_ids = sorted({item[0].scope_id for item in scored})
    for sid in scope_ids:
        row = np.array([1.0 if item[0].scope_id == sid else 0.0 for item in scored], dtype=float)
        rows_a.append(row)
        cap = next(item[0].scope_cap_usd for item in scored if item[0].scope_id == sid)
        ubs_a.append(cap)
    # 3. Shared caps
    for sc in intent.shared_caps:
        row = np.array([1.0 if item[0].ad_variant_id in sc.ad_ids else 0.0 for item in scored], dtype=float)
        if np.any(row):
            rows_a.append(row)
            ubs_a.append(sc.cap_usd)

    constraints = LinearConstraint(np.vstack(rows_a), -np.inf, np.array(ubs_a, dtype=float))
    res = milp(
        c=obj_coeffs,
        integrality=np.zeros(n, dtype=int),
        bounds=(lb, ub),
        constraints=constraints,
    )

    allocs: list[dict[str, Any]] = []
    spent = 0.0
    proj_outcomes = 0.0
    proj_nv = 0.0
    binding: list[str] = []

    if res.success and res.x is not None:
        for idx, val in enumerate(res.x):
            if val > 1e-4:
                c, rate, cap = scored[idx]
                amt = _clean_amount(float(val))
                allocs.append(
                    {
                        "ad_variant_id": c.ad_variant_id,
                        "scope": {"scope_id": c.scope_id},
                        "allocation_usd": amt,
                    }
                )
                spent += float(amt)
                proj_outcomes += float(amt) * (c.qualifying_outcomes / c.spend_usd)
                if intent.objective == "net_value":
                    proj_nv += float(amt) * rate
                if abs(float(amt) - cap) < 1e-3:
                    binding.append(f"{c.ad_variant_id} in {c.scope_id} hit cap ${_clean_amount(cap)}")

    if abs(spent - budget) < 1e-3:
        binding.append(f"Total rollout budget ${_clean_amount(budget)} fully allocated")
    elif spent < budget:
        binding.append(f"Residual ${_clean_amount(budget - spent)} unallocated after eligible caps")

    return {
        "allocations": allocs,
        "unallocated_budget_usd": _clean_amount(max(0.0, budget - spent)),
        "binding_constraints": binding,
        "solver_method": "scipy_lp",
        "projected_outcomes": round(proj_outcomes, 2),
        "projected_net_value_usd": round(proj_nv, 2),
    }

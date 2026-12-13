"""Phase 6: Deterministic Financial and Quantitative Intelligence."""
from __future__ import annotations

import math
from typing import Any


def safe_div(num: float, den: float) -> float | None:
    if den == 0:
        return None
    return num / den


def check_secondary_limit(value_pct: float | None, operator: str, limit_pct: float) -> bool | None:
    if value_pct is None:
        return None
    if operator == "<=":
        return value_pct <= limit_pct + 1e-9
    if operator == "<":
        return value_pct < limit_pct - 1e-9
    if operator == ">=":
        return value_pct >= limit_pct - 1e-9
    if operator == ">":
        return value_pct > limit_pct + 1e-9
    if operator in ("=", "=="):
        return abs(value_pct - limit_pct) <= 1e-9
    raise ValueError(f"Unsupported secondary operator: {operator}")


def compute_cost_per_outcome(spend_usd: float, outcomes: int | None) -> float | None:
    if outcomes is None or outcomes <= 0:
        return None
    return round(spend_usd / outcomes, 2)


def compute_outcomes_per_dollar(spend_usd: float, outcomes: int | None) -> float | None:
    if outcomes is None or spend_usd <= 0:
        return None
    return outcomes / spend_usd


def compute_net_value(
    outcomes: int | None,
    unit_value_usd: float | None,
    incentive_cost_usd: float,
    spend_usd: float,
) -> float | None:
    if outcomes is None or unit_value_usd is None:
        return None
    net_unit = unit_value_usd - incentive_cost_usd
    return round(outcomes * net_unit - spend_usd, 2)


def project_block_outcomes(
    block_price_usd: float,
    hist_spend_usd: float,
    hist_outcomes: int | None,
    rounding: str = "floor",
) -> int | None:
    if hist_outcomes is None or hist_spend_usd <= 0:
        return None
    raw = block_price_usd * (hist_outcomes / hist_spend_usd)
    if rounding == "floor":
        return math.floor(raw + 1e-9)
    return round(raw)


def compute_cohort_headroom(
    numerator: int | None,
    denominator: int | None,
    operator: str,
    limit_pct: float,
) -> dict[str, Any]:
    """Computes percentage-point cushion and exact adverse-event tolerance (+1 stress test)."""
    if numerator is None or denominator is None or denominator <= 0:
        return {"available": False}
    rate_pct = round((numerator / denominator) * 100.0, 2)
    if operator in ("<=", "<"):
        cushion_pp = round(limit_pct - rate_pct, 2)
        stress_num = numerator + 1
        stress_rate_pct = round((stress_num / denominator) * 100.0, 2)
        stress_passes = check_secondary_limit(stress_rate_pct, operator, limit_pct)
        # Max numerator allowed under limit
        if operator == "<=":
            max_num = math.floor((limit_pct / 100.0) * denominator + 1e-9)
        else:
            max_num = math.ceil((limit_pct / 100.0) * denominator - 1e-9) - 1
        return {
            "available": True,
            "current_rate_pct": rate_pct,
            "cushion_pp": cushion_pp,
            "max_adverse_events_allowed": max_num,
            "additional_adverse_events_tolerated": max(0, max_num - numerator),
            "plus_one_adverse_rate_pct": stress_rate_pct,
            "plus_one_passes": stress_passes,
        }
    else:
        cushion_pp = round(rate_pct - limit_pct, 2)
        stress_num = max(0, numerator - 1)
        stress_rate_pct = round((stress_num / denominator) * 100.0, 2)
        stress_passes = check_secondary_limit(stress_rate_pct, operator, limit_pct)
        return {
            "available": True,
            "current_rate_pct": rate_pct,
            "cushion_pp": cushion_pp,
            "minus_one_success_rate_pct": stress_rate_pct,
            "minus_one_passes": stress_passes,
        }


def compute_ctr_and_cpc(impressions: int, clicks: int, spend_usd: float) -> dict[str, float | None]:
    ctr = round((clicks / impressions) * 100.0, 2) if impressions > 0 else None
    cpc = round(spend_usd / clicks, 2) if clicks > 0 else None
    return {"ctr_pct": ctr, "cpc_usd": cpc}


def aggregate_deliveries(items: list[dict[str, Any]]) -> dict[str, Any]:
    """Aggregates underlying counts before calculating combined rates (never averaging percentages)."""
    total_spend = sum(float(x.get("spend_usd", 0.0)) for x in items)
    total_imp = sum(int(x.get("impressions", 0)) for x in items)
    total_clicks = sum(int(x.get("clicks", 0)) for x in items)
    outcomes_list = [x.get("qualifying_outcomes") for x in items]
    all_outcomes_known = all(o is not None for o in outcomes_list) and len(outcomes_list) > 0
    total_outcomes = sum(int(o) for o in outcomes_list) if all_outcomes_known else None

    sec_nums = [x.get("sec_numerator") for x in items]
    sec_dens = [x.get("sec_denominator") for x in items]
    all_sec_known = (
        len(sec_nums) > 0
        and all(n is not None for n in sec_nums)
        and all(d is not None and d > 0 for d in sec_dens)
    )
    total_sec_num = sum(int(n) for n in sec_nums) if all_sec_known else None
    total_sec_den = sum(int(d) for d in sec_dens) if all_sec_known else None
    combined_sec_pct = (
        round((total_sec_num / total_sec_den) * 100.0, 2)
        if all_sec_known and total_sec_den and total_sec_den > 0
        else None
    )
    return {
        "spend_usd": round(total_spend, 2),
        "impressions": total_imp,
        "clicks": total_clicks,
        "qualifying_outcomes": total_outcomes,
        "cost_per_outcome": compute_cost_per_outcome(total_spend, total_outcomes),
        "secondary_numerator": total_sec_num,
        "secondary_denominator": total_sec_den,
        "secondary_rate_pct": combined_sec_pct,
    }

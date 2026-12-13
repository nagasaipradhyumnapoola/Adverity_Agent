"""Inspect multi-snapshot reports, ad_limits, ab_tests, and all 500 request patterns."""
from __future__ import annotations

import csv
import json
import sqlite3
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATASET = ROOT / "dataset"


def q(db_name: str, sql: str) -> list[dict]:
    conn = sqlite3.connect(f"file:{DATASET / db_name}?mode=ro", uri=True)
    conn.row_factory = sqlite3.Row
    rows = [dict(r) for r in conn.execute(sql).fetchall()]
    conn.close()
    return rows


def main() -> None:
    print("=== OUTCOME_REPORTS MULTI-SNAPSHOT EXAMPLES ===")
    rows = q(
        "outcome_reports.sqlite",
        """SELECT o.* FROM outcome_reports o
           JOIN (SELECT delivery_id, event FROM outcome_reports GROUP BY delivery_id, event HAVING COUNT(*) > 1 LIMIT 5) m
           ON o.delivery_id=m.delivery_id AND o.event=m.event
           ORDER BY o.delivery_id, o.event, o.reported_on""",
    )
    for r in rows[:20]:
        print(" ", r)

    print("\n=== OUTCOME_REPORTS DISTINCT MEASUREMENT_DEFINITION (SAMPLE 15) ===")
    for r in q("outcome_reports.sqlite", "SELECT DISTINCT measurement_definition FROM outcome_reports LIMIT 15"):
        print(" ", r["measurement_definition"])

    print("\n=== SECONDARY_REPORTS MULTI-SNAPSHOT EXAMPLES ===")
    srows = q(
        "secondary_reports.sqlite",
        """SELECT s.* FROM secondary_reports s
           JOIN (SELECT delivery_id, metric FROM secondary_reports GROUP BY delivery_id, metric HAVING COUNT(*) > 1 LIMIT 5) m
           ON s.delivery_id=m.delivery_id AND s.metric=m.metric
           ORDER BY s.delivery_id, s.metric, s.reported_on""",
    )
    for r in srows[:20]:
        print(" ", r)

    print("\n=== AD_LIMITS ALL DISTINCT REASONS ===")
    lrows = q("ad_limits.sqlite", "SELECT reason, COUNT(*) c, MIN(max_spend_usd) min_s, MAX(max_spend_usd) max_s, MIN(remaining_capacity) min_cap, MAX(remaining_capacity) max_cap FROM ad_limits GROUP BY reason ORDER BY c DESC")
    for r in lrows:
        print(f"  [{r['c']}] spend=({r['min_s']}..{r['max_s']}) cap=({r['min_cap']}..{r['max_cap']}) :: {r['reason']}")

    print("\n=== AB_TESTS DISTINCT ASSIGNMENT METHODS & CHANGED ELEMENTS ===")
    print("assignment_method:", q("ab_tests.sqlite", "SELECT assignment_method, COUNT(*) c FROM ab_tests GROUP BY assignment_method"))
    print("multi deliveries per arm:", q("ab_tests.sqlite", "SELECT comparison_id, arm_id, COUNT(*) c FROM ab_tests GROUP BY comparison_id, arm_id HAVING c > 1 LIMIT 10"))

    print("\n=== CHECK ALL 500 SCORED REQUESTS FOR SPECIAL PATTERNS ===")
    with (DATASET / "marketing_requests.csv").open("r", encoding="utf-8") as f:
        reqs = list(csv.DictReader(f))
    # Print examples of net_value, max_confirmed_outcomes, incentive_cost_usd, zero budget, >=/< operators, discrete/shared/bundle
    print("Non-<= operators:", [ (r["case_id"], r["secondary_operator"], r["secondary_limit_pct"], r["question"][:120]) for r in reqs if r["secondary_operator"] != "<=" ][:10])
    print("incentive_cost_usd != '':", [ (r["case_id"], r["outcome_value_usd"], r["incentive_cost_usd"], r["question"]) for r in reqs if r["incentive_cost_usd"] ][:5])
    print("net_value without outcome_value_usd:", [ (r["case_id"], r["objective"], r["outcome_value_usd"], r["question"][:160]) for r in reqs if r["objective"] == "net_value" and not r["outcome_value_usd"] ][:10])


if __name__ == "__main__":
    main()

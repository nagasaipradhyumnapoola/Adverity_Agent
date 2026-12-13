"""Summarize all ad_limits patterns, outcome stages, and 500 request families."""
from __future__ import annotations

import csv
import re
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
    print("=== OUTCOME STAGES & EVENTS ===")
    print(q("outcome_reports.sqlite", "SELECT stage, COUNT(*) c FROM outcome_reports GROUP BY stage"))
    print("Multiple outcome_reports for same delivery_id, event, reported_on:",
          q("outcome_reports.sqlite", "SELECT COUNT(*) c FROM (SELECT delivery_id, event, reported_on, COUNT(*) n FROM outcome_reports GROUP BY delivery_id, event, reported_on HAVING n > 1)"))
    print("Multiple secondary_reports for same delivery_id, metric, reported_on:",
          q("secondary_reports.sqlite", "SELECT COUNT(*) c FROM (SELECT delivery_id, metric, reported_on, COUNT(*) n FROM secondary_reports GROUP BY delivery_id, metric, reported_on HAVING n > 1)"))

    print("\n=== AD_LIMITS UNIQUE REASONS ===")
    lrows = q("ad_limits.sqlite", "SELECT limit_id, scope_id, ad_id, max_spend_usd, remaining_capacity, effective_on, reported_on, reason FROM ad_limits")
    by_reason = defaultdict(list)
    for r in lrows:
        by_reason[r["reason"]].append(r)
    print(f"Total ad_limits rows: {len(lrows)}, distinct reasons: {len(by_reason)}")
    for reason, items in sorted(by_reason.items(), key=lambda x: -len(x[1])):
        ex = items[0]
        print(f"[{len(items):3d}] spend={ex['max_spend_usd']} cap={ex['remaining_capacity']} eff={ex['effective_on']} rep={ex['reported_on']} | {reason}")

    print("\n=== CLUSTER 500 REQUESTS BY BOILERPLATE / SUFFIX / STRUCTURE ===")
    with (DATASET / "marketing_requests.csv").open("r", encoding="utf-8") as f:
        reqs = list(csv.DictReader(f))
    # Group by recurring sentences or themes
    themes = Counter()
    for r in reqs:
        qt = r["question"]
        tags = []
        if "shared" in qt.lower() or "cap" in qt.lower() or "combined" in qt.lower():
            tags.append("cap/shared")
        if "mutually exclusive" in qt.lower() or "full-budget" in qt.lower() or "block" in qt.lower() or "increment" in qt.lower() or "whole" in qt.lower():
            tags.append("discrete/bundle")
        if "contribution" in qt.lower() or r["objective"] == "net_value":
            tags.append("net_value")
        if r["objective"] == "max_confirmed_outcomes":
            tags.append("max_outcomes")
        if "cross-check" in qt.lower() or "clearance" in qt.lower() or "sign-off" in qt.lower() or "approved" in qt.lower():
            tags.append("creative_clearance/approval")
        if "test" in qt.lower() or "a/b" in qt.lower() or "experiment" in qt.lower() or "comparison" in qt.lower():
            tags.append("ab_test")
        if "video" in qt.lower() or "opening" in qt.lower() or "timestamp" in qt.lower() or "segment" in qt.lower() or "still" in qt.lower() or "image" in qt.lower() or "copy" in qt.lower():
            tags.append("creative")
        if "peer" in qt.lower() or "competitor" in qt.lower():
            tags.append("peer")
        if float(r["budget_usd"]) == 0:
            tags.append("zero_budget")
        if "stress" in qt.lower() or "additional" in qt.lower() or "reversed" in qt.lower() or "cushion" in qt.lower() or "one more" in qt.lower():
            tags.append("sensitivity")
        if "forecast" in qt.lower() or "project" in qt.lower():
            tags.append("forecast")
        themes[tuple(tags)] += 1
    for k, v in themes.most_common(30):
        print(f"  {v:3d}: {k}")

    print("\n=== ALL DISTINCT TAIL INSTRUCTIONS IN 500 REQUESTS ===")
    # Check recurring structural patterns like "The reservations are full-budget alternatives"
    patterns = [
        "reservations are full-budget",
        "discrete",
        "increment",
        "block",
        "mutually exclusive",
        "combined",
        "shared",
        "peer",
        "video",
        "image",
        "copy",
        "headline",
        "timestamp",
        "cost_per_outcome",
        "per-order incentive",
        "signing",
        "signed contribution",
        "forecast",
        "test",
        "minimum",
        "deadline",
        "add full delivery days",
    ]
    for p in patterns:
        matches = [r["case_id"] for r in reqs if p in r["question"].lower()]
        print(f"  '{p}': {len(matches)} cases (e.g. {matches[:3]})")


if __name__ == "__main__":
    main()

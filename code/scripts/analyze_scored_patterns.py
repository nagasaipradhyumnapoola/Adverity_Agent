"""Analyze all 500 scored cases' data patterns and constraint families."""
from __future__ import annotations

import csv
import re
import sqlite3
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATASET = ROOT / "dataset"


def q(db_name: str, sql: str, params: tuple = ()) -> list[dict]:
    conn = sqlite3.connect(f"file:{DATASET / db_name}?mode=ro", uri=True)
    conn.row_factory = sqlite3.Row
    rows = [dict(r) for r in conn.execute(sql, params).fetchall()]
    conn.close()
    return rows


def main() -> None:
    with (DATASET / "marketing_requests.csv").open("r", encoding="utf-8") as f:
        reqs = list(csv.DictReader(f))

    # 1. Check outcome_reports funnel events vs outcome events
    print("=== OUTCOME_REPORTS EVENTS BY STAGE (SAMPLE) ===")
    print("funnel events:", q("outcome_reports.sqlite", "SELECT DISTINCT event FROM outcome_reports WHERE stage='funnel' LIMIT 20"))
    print("outcome count:", q("outcome_reports.sqlite", "SELECT COUNT(DISTINCT event) c FROM outcome_reports WHERE stage='outcome'"))

    # 2. Check how ad_limits joins to scored cases
    scored_ids = {r["case_id"] for r in reqs}
    req_by_id = {r["case_id"]: r for r in reqs}
    scopes = q("case_scopes.sqlite", "SELECT * FROM case_scopes")
    scopes_by_case = defaultdict(list)
    case_by_scope = {}
    for s in scopes:
        scopes_by_case[s["case_id"]].append(s)
        case_by_scope[s["scope_id"]] = s["case_id"]

    limits = q("ad_limits.sqlite", "SELECT * FROM ad_limits")
    multi_limits = defaultdict(list)
    for l in limits:
        cid = case_by_scope.get(l["scope_id"])
        if cid in scored_ids:
            multi_limits[(cid, l["scope_id"], l["ad_id"])].append(l)

    print(f"\nScored (case, scope, ad) with ad_limits: {len(multi_limits)}")
    multi_cnt = sum(1 for v in multi_limits.values() if len(v) > 1)
    print(f"With >1 limit row for same (case, scope, ad): {multi_cnt}")
    for k, v in list(multi_limits.items()):
        if len(v) > 1:
            print(f"  {k} (as_of={req_by_id[k[0]]['as_of']}):")
            for row in sorted(v, key=lambda x: (x["reported_on"], x["effective_on"])):
                print(f"    rep={row['reported_on']} eff={row['effective_on']} spend={row['max_spend_usd']} cap={row['remaining_capacity']} | {row['reason'][:110]}")
            break

    # Print all distinct limit reason templates (replacing numbers/dates/brands)
    print("\n=== SAMPLE DISTINCT AD_LIMITS REASONS FOR SCORED CASES (FIRST 40) ===")
    seen_prefixes = set()
    for l in limits:
        cid = case_by_scope.get(l["scope_id"])
        if cid not in scored_ids:
            continue
        pref = l["reason"][:45]
        if pref not in seen_prefixes:
            seen_prefixes.add(pref)
            print(f"  [{cid} as_of={req_by_id[cid]['as_of']}] rep={l['reported_on']} eff={l['effective_on']} spend={l['max_spend_usd']} cap={l['remaining_capacity']} :: {l['reason']}")
            if len(seen_prefixes) >= 40:
                break

    # 3. Sample 25 diverse scored questions across different patterns
    print("\n=== DIVERSE SCORED QUESTIONS ===")
    samples_shown = set()
    for r in reqs:
        ql = r["question"].lower()
        tag = None
        if "mutually exclusive" in ql or "reservations are full-budget" in ql:
            tag = "full_budget_alt"
        elif r["objective"] == "net_value" and not r["outcome_value_usd"]:
            tag = "net_value_no_col"
        elif r["objective"] == "net_value" and r["outcome_value_usd"]:
            tag = "net_value_with_col"
        elif r["objective"] == "max_confirmed_outcomes" and "block" in ql:
            tag = "max_outcomes_block"
        elif r["secondary_operator"] not in ("<=", ">="):
            tag = f"op_{r['secondary_operator']}"
        elif "shared" in ql:
            tag = "shared"
        elif "peer" in ql:
            tag = "peer"
        elif "video" in ql or "timestamp" in ql:
            tag = "video"
        elif "crop" in ql or "image" in ql or "photo" in ql:
            tag = "image"
        elif "test" in ql and "deadline" in ql:
            tag = "test_deadline"
        elif float(r["budget_usd"]) == 0:
            tag = "zero_budget"
        if tag and tag not in samples_shown:
            samples_shown.add(tag)
            print(f"\n[{tag}] {r['case_id']} ({r['campaign_id']}, as_of={r['as_of']}, deadline={r['decision_deadline']}, budget={r['budget_usd']}, obj={r['objective']}, val={r['outcome_value_usd']}, inc={r['incentive_cost_usd']}, sec={r['secondary_metric']} {r['secondary_operator']} {r['secondary_limit_pct']}):")
            print(f"  Q: {r['question']}")


if __name__ == "__main__":
    main()

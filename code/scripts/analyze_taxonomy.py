"""Deep schema, join, and taxonomy analysis of dataset and sample_output.csv."""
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
    print("=== SQLITE DISTINCT & SAMPLE INSPECTION ===")
    print("ads.ad_source:", q("ads.sqlite", "SELECT ad_source, COUNT(*) c FROM ads GROUP BY ad_source"))
    print("ads media extensions:", q("ads.sqlite", "SELECT CASE WHEN media_path LIKE '%.mp4' THEN 'mp4' WHEN media_path LIKE '%.jpg' THEN 'jpg' ELSE 'none/other' END kind, COUNT(*) c FROM ads GROUP BY kind"))
    print("case_scopes eligible:", q("case_scopes.sqlite", "SELECT eligible, COUNT(*) c, MIN(max_spend_usd) min_cap, MAX(max_spend_usd) max_cap FROM case_scopes GROUP BY eligible"))
    print("ad_limits reasons:", q("ad_limits.sqlite", "SELECT reason, COUNT(*) c FROM ad_limits GROUP BY reason"))
    print("ad_limits sample:", q("ad_limits.sqlite", "SELECT * FROM ad_limits LIMIT 5"))
    print("outcome_reports stages/defs:", q("outcome_reports.sqlite", "SELECT stage, COUNT(*) c FROM outcome_reports GROUP BY stage"))
    print("outcome_reports multiple per (delivery_id, event):", q("outcome_reports.sqlite", "SELECT COUNT(*) multi_cnt FROM (SELECT delivery_id, event, COUNT(*) c FROM outcome_reports GROUP BY delivery_id, event HAVING c > 1)"))
    print("outcome_reports sample multi:", q("outcome_reports.sqlite", "SELECT o.* FROM outcome_reports o JOIN (SELECT delivery_id, event FROM outcome_reports GROUP BY delivery_id, event HAVING COUNT(*) > 1 LIMIT 2) m ON o.delivery_id=m.delivery_id AND o.event=m.event"))
    print("secondary_reports sample & multi:", q("secondary_reports.sqlite", "SELECT COUNT(*) multi_cnt FROM (SELECT delivery_id, metric, COUNT(*) c FROM secondary_reports GROUP BY delivery_id, metric HAVING c > 1)"))
    print("secondary_reports null numerator:", q("secondary_reports.sqlite", "SELECT COUNT(*) null_num, SUM(CASE WHEN denominator=0 THEN 1 ELSE 0 END) zero_den FROM secondary_reports WHERE numerator IS NULL OR denominator=0"))
    print("secondary_reports sample null:", q("secondary_reports.sqlite", "SELECT * FROM secondary_reports WHERE numerator IS NULL LIMIT 5"))
    print("ab_tests sample:", q("ab_tests.sqlite", "SELECT * FROM ab_tests LIMIT 6"))
    print("video_segment_metrics sample:", q("video_segment_metrics.sqlite", "SELECT * FROM video_segment_metrics LIMIT 6"))

    print("\n=== CSV REQUESTS COMPARISON (SAMPLE 37 vs SCORED 500) ===")
    for fname in ["sample_marketing_requests.csv", "marketing_requests.csv"]:
        with (DATASET / fname).open("r", encoding="utf-8") as f:
            rows = list(csv.DictReader(f))
        print(f"\n-- {fname} ({len(rows)} rows) --")
        print("objectives:", Counter(r["objective"] for r in rows))
        print("operators:", Counter(r["secondary_operator"] for r in rows))
        print("budgets min/max/zero:", min(float(r["budget_usd"]) for r in rows), max(float(r["budget_usd"]) for r in rows), sum(1 for r in rows if float(r["budget_usd"]) == 0))
        print("outcome_value_usd present:", sum(1 for r in rows if r["outcome_value_usd"]))
        print("incentive_cost_usd present:", sum(1 for r in rows if r["incentive_cost_usd"]))

        # Keyword pattern discovery in question text
        kw_groups = {
            "test/ab/experiment": ["test", "a/b", "experiment", "arm", "comparison"],
            "creative/video/image/copy/timestamp": ["video", "image", "still", "copy", "headline", "opening", "timestamp", "frame", "creative", "shot", "cta"],
            "peer/competitor": ["peer", "competitor", "similar company", "meesho", "benchmark"],
            "pending/cutoff/late/arrives": ["pending", "arrive", "tomorrow", "cutoff", "deadline", "settle", "mature", "unfinished"],
            "discrete/block/bundle/increment": ["increment", "block", "bundle", "discrete", "package", "slot", "either", "exclusive", "both"],
            "shared_cap/state_cap/market_cap": ["shared", "combined cap", "same", "market cap", "state cap", "overall cap"],
            "capacity/stock/fulfillment": ["capacity", "stock", "limit", "cap", "reopen"],
            "stress_test/additional/reversed/sensitivity": ["stress", "additional", "one more", "second", "reversed", "what if", "cushion", "headroom", "room"],
            "forecast/projected": ["forecast", "project", "expect"],
            "zero_budget": [],
        }
        counts = Counter()
        for r in rows:
            ql = r["question"].lower()
            if float(r["budget_usd"]) == 0:
                counts["zero_budget"] += 1
            for g, kws in kw_groups.items():
                if kws and any(k in ql for k in kws):
                    counts[g] += 1
        print("question patterns:", dict(counts))

    print("\n=== SAMPLE OUTPUT ANALYSIS (37 rows) ===")
    with (DATASET / "sample_output.csv").open("r", encoding="utf-8") as f:
        souts = list(csv.DictReader(f))
    has_alloc = sum(1 for r in souts if json.loads(r["allocations_json"]))
    has_creative = sum(1 for r in souts if json.loads(r["creative_recommendations_json"]))
    has_comp = sum(1 for r in souts if json.loads(r["comparisons_json"]))
    print(f"sample_output rows={len(souts)}, with allocations={has_alloc}, with creative_recs={has_creative}, with comparisons={has_comp}")
    for r in souts:
        comps = json.loads(r["comparisons_json"])
        cre = json.loads(r["creative_recommendations_json"])
        if comps or cre or r["case_id"] in ("case_12", "case_25", "case_27", "case_34", "case_35", "case_636", "case_637"):
            print(f"\n[{r['case_id']}] unalloc={r['unallocated_budget_usd']} allocs={r['allocations_json']}")
            if cre:
                print("  creative_recs:", json.dumps(cre, ensure_ascii=False))
            if comps:
                print("  comparisons:", json.dumps(comps, ensure_ascii=False))
            print("  rationale:", r["rationale"])


if __name__ == "__main__":
    main()

"""Inspect all creative clearance rules, ads catalog, ab_tests, and video_segment_metrics."""
from __future__ import annotations

import csv
import sqlite3
from collections import defaultdict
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
    print("=== AD_LIMITS WITH CREATIVE / CLEARANCE / SIGN-OFF / TEST SLOTS ===")
    lrows = q("ad_limits.sqlite", "SELECT * FROM ad_limits")
    creative_limits = [
        r for r in lrows
        if any(k in r["reason"].lower() for k in ["cross-check", "sign-off", "render", "crop", "image", "video", "caption", "cta", "parlour", "photo", "cup", "artwork"])
    ]
    print(f"Total creative-rule ad_limits rows: {len(creative_limits)}")
    seen = set()
    for r in creative_limits:
        if r["reason"] not in seen:
            seen.add(r["reason"])
            print(f"  [{r['limit_id']}] scope={r['scope_id']} ad={r['ad_id']} spend={r['max_spend_usd']} cap={r['remaining_capacity']} eff={r['effective_on']} rep={r['reported_on']}")
            print(f"    -> {r['reason']}")

    print("\n=== AD_LIMITS WITH TEST SLOTS / FINANCE TERMS ===")
    other_limits = [
        r for r in lrows
        if r not in creative_limits and r["reason"] not in {
            "Placement approval for this variant and segment.",
            "Current signed spend clearance for this placement.",
            "Current approved ceiling for this delivery line.",
            "Approved local backup capacity.",
            "Earlier provisional allocation limit.",
            "Next allocation window after the current booking closes.",
            "Provisional clearance before the placement review.",
            "Revised placement clearance after the next inventory check.",
            "Signed placement clearance for the current rollout.",
            "Earlier provisional booking quote. The signed quote supersedes it.",
        }
    ]
    print(f"Total special non-creative ad_limits rows: {len(other_limits)}")
    seen2 = set()
    for r in other_limits:
        key = r["reason"][:60]
        if key not in seen2:
            seen2.add(key)
            print(f"  [{r['limit_id']}] scope={r['scope_id']} ad={r['ad_id']} spend={r['max_spend_usd']} cap={r['remaining_capacity']} eff={r['effective_on']} rep={r['reported_on']}")
            print(f"    -> {r['reason']}")

    print("\n=== SAMPLE ADS FROM ADS.SQLITE ===")
    for r in q("ads.sqlite", "SELECT * FROM ads LIMIT 10"):
        print(" ", r)


if __name__ == "__main__":
    main()

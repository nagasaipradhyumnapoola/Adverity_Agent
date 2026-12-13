"""Inspect all 37 sample cases joined with SQLite tables vs sample_output.csv."""
from __future__ import annotations

import csv
import json
import sqlite3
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
    with (DATASET / "sample_marketing_requests.csv").open("r", encoding="utf-8") as f:
        sreqs = {r["case_id"]: r for r in csv.DictReader(f)}
    with (DATASET / "sample_output.csv").open("r", encoding="utf-8") as f:
        souts = {r["case_id"]: r for r in csv.DictReader(f)}

    print(f"Samples: {len(sreqs)} requests, {len(souts)} outputs")
    # Check ad_limits present in sample cases
    for cid, req in sreqs.items():
        scopes = q("case_scopes.sqlite", "SELECT * FROM case_scopes WHERE case_id = ?", (cid,))
        scope_ids = [s["scope_id"] for s in scopes]
        limits = []
        if scope_ids:
            ph = ",".join("?" * len(scope_ids))
            limits = q("ad_limits.sqlite", f"SELECT * FROM ad_limits WHERE scope_id IN ({ph})", tuple(scope_ids))
        deliveries = []
        if scope_ids:
            ph = ",".join("?" * len(scope_ids))
            deliveries = q("delivery_report.sqlite", f"SELECT * FROM delivery_report WHERE scope_id IN ({ph})", tuple(scope_ids))
        del_ids = [d["delivery_id"] for d in deliveries]
        ab = []
        vids = []
        if del_ids:
            ph = ",".join("?" * len(del_ids))
            ab = q("ab_tests.sqlite", f"SELECT * FROM ab_tests WHERE delivery_id IN ({ph})", tuple(del_ids))
            vids = q("video_segment_metrics.sqlite", f"SELECT * FROM video_segment_metrics WHERE delivery_id IN ({ph})", tuple(del_ids))
        out = souts[cid]
        allocs = json.loads(out["allocations_json"])
        cre = json.loads(out["creative_recommendations_json"])
        comp = json.loads(out["comparisons_json"])
        if limits or ab or vids or cre or comp or req["objective"] != "cost_per_outcome" or float(req["budget_usd"]) == 0:
            print(f"{cid} ({req['campaign_id']}, as_of={req['as_of']}, budget={req['budget_usd']}, obj={req['objective']}):")
            print(f"  scopes={len(scopes)}, limits={len(limits)}, dels={len(deliveries)}, ab={len(ab)}, vids={len(vids)}")
            print(f"  allocs={allocs} unalloc={out['unallocated_budget_usd']}")
            if limits:
                for l in limits:
                    print(f"    limit: {l}")


if __name__ == "__main__":
    main()

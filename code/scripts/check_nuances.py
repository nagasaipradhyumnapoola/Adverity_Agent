"""Check remaining Phase 1 nuances: null eligible scopes, ab_tests confounding, creative clearance cases."""
from __future__ import annotations

import csv
import sqlite3
from collections import Counter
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
    print("case_scopes where eligible IS NULL (sample 5):")
    for r in q("case_scopes.sqlite", "SELECT * FROM case_scopes WHERE eligible IS NULL LIMIT 5"):
        print(" ", r)

    print("\nDistinct ab_tests assignment_method, changed_element, held_fixed (sample 15):")
    for r in q("ab_tests.sqlite", "SELECT DISTINCT assignment_method, changed_element, held_fixed FROM ab_tests LIMIT 15"):
        print(" ", r)

    print("\nCases with secondary_operator != '<=':")
    with (DATASET / "marketing_requests.csv").open("r", encoding="utf-8") as f:
        reqs = list(csv.DictReader(f))
    for r in reqs:
        if r["secondary_operator"] != "<=":
            print(" ", r["case_id"], r["secondary_operator"], r["secondary_limit_pct"], r["secondary_metric"])

    print("\nCases with 'block' or 'reservations are full-budget' or 'shared':")
    block_cases = [r for r in reqs if "block" in r["question"].lower() and r["objective"] == "max_confirmed_outcomes"]
    if block_cases:
        print("  max_confirmed_outcomes + block example:", block_cases[0]["case_id"], block_cases[0]["question"])

    print("\nCases with 'peer' or 'competitor' (first 3):")
    for r in [x for x in reqs if "peer" in x["question"].lower() or "competitor" in x["question"].lower()][:3]:
        print(" ", r["case_id"], r["question"])


if __name__ == "__main__":
    main()

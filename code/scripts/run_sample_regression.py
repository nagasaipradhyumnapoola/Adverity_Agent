"""Phase 14.4: Regression comparison of AgentOrchestrator against all 37 sample_output.csv plans."""
from __future__ import annotations

import csv
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from backend.agent.orchestrator import AgentOrchestrator
from backend.config import DATASET_DIR


def main() -> None:
    orch = AgentOrchestrator()
    with (DATASET_DIR / "sample_output.csv").open("r", encoding="utf-8") as f:
        gold = {r["case_id"]: r for r in csv.DictReader(f)}

    exact_alloc = 0
    exact_unalloc = 0
    mismatches = []

    for cid, g in gold.items():
        plan = orch.solve_case(cid, run_id="sample_regression")
        g_allocs = {
            (a["ad_variant_id"], a["scope"]["scope_id"]): float(a["allocation_usd"])
            for a in json.loads(g["allocations_json"])
        }
        p_allocs = {
            (a["ad_variant_id"], a["scope"]["scope_id"]): float(a["allocation_usd"])
            for a in plan.allocations
        }
        g_unalloc = float(g["unallocated_budget_usd"])
        p_unalloc = float(plan.unallocated_budget_usd)

        alloc_ok = g_allocs == p_allocs
        unalloc_ok = abs(g_unalloc - p_unalloc) < 1e-3
        if alloc_ok:
            exact_alloc += 1
        if unalloc_ok:
            exact_unalloc += 1
        if not alloc_ok or not unalloc_ok or plan.verification_verdict != "PASS":
            mismatches.append(
                {
                    "case_id": cid,
                    "gold_alloc": g_allocs,
                    "pred_alloc": p_allocs,
                    "gold_unalloc": g_unalloc,
                    "pred_unalloc": p_unalloc,
                    "verdict": plan.verification_verdict,
                    "failed_checks": [c.model_dump() for c in plan.verification_checks if not c.passed],
                }
            )

    print(f"Sample Regression (N={len(gold)}):")
    print(f"  Exact allocations match: {exact_alloc}/{len(gold)}")
    print(f"  Exact unallocated match: {exact_unalloc}/{len(gold)}")
    if mismatches:
        print(f"  Mismatches ({len(mismatches)}):")
        for m in mismatches:
            print("   ", m)


if __name__ == "__main__":
    main()

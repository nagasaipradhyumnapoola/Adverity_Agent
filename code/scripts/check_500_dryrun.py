"""Diagnostic dry-run across all 500 scored requests + deep check on sample creative/comparison cases."""
from __future__ import annotations

import csv
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from backend.agent.orchestrator import AgentOrchestrator
from backend.config import DATASET_DIR


def main() -> None:
    orch = AgentOrchestrator()

    print("=== SAMPLE DEEP CHECK (case_01, case_30, case_32, case_33, case_34, case_636, case_637) ===")
    for cid in ["case_01", "case_30", "case_32", "case_33", "case_34", "case_636", "case_637"]:
        p = orch.solve_case(cid, run_id="deep_sample")
        print(f"\n[{cid}] verdict={p.verification_verdict} allocs={p.allocations} unalloc={p.unallocated_budget_usd}")
        print("  cre:", json.dumps(p.creative_recommendations, ensure_ascii=False))
        print("  comp:", json.dumps(p.comparisons, ensure_ascii=False))

    print("\n=== 500 SCORED DRY RUN ===")
    t0 = time.perf_counter()
    with (DATASET_DIR / "marketing_requests.csv").open("r", encoding="utf-8") as f:
        reqs = list(csv.DictReader(f))

    pass_cnt = 0
    fail_cases = []
    zero_alloc_nonzero_bud = []
    errors = []

    for r in reqs:
        cid = r["case_id"]
        try:
            p = orch.solve_case(cid, run_id="scored_dryrun")
            if p.verification_verdict == "PASS":
                pass_cnt += 1
            else:
                fail_cases.append((cid, [c.model_dump() for c in p.verification_checks if not c.passed]))
            if not p.allocations and p.budget_usd > 0:
                zero_alloc_nonzero_bud.append((cid, p.rationale))
        except Exception as exc:
            errors.append((cid, str(exc)))

    elapsed = time.perf_counter() - t0
    print(f"Completed 500 cases in {elapsed:.2f}s: PASS={pass_cnt}/500, FAIL={len(fail_cases)}, ERRORS={len(errors)}")
    print(f"Zero-alloc with budget>0: {len(zero_alloc_nonzero_bud)}")
    for z in zero_alloc_nonzero_bud[:10]:
        print(" ", z)
    if fail_cases:
        print("FAIL CASES:", fail_cases[:5])
    if errors:
        print("ERRORS:", errors[:5])


if __name__ == "__main__":
    main()

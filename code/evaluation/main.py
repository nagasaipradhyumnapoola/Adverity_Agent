"""CLI entry point for independent evaluation of scored requests."""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

CODE_DIR = Path(__file__).resolve().parents[1]
if str(CODE_DIR) not in sys.path:
    sys.path.insert(0, str(CODE_DIR))

from backend.agent.orchestrator import AgentOrchestrator
from evaluation.evaluator import evaluate_plans


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate Adverity Agent across requests.")
    parser.add_argument("--split", choices=["scored", "sample"], default="scored")
    parser.add_argument("--run-id", default="scored_eval_run")
    args = parser.parse_args()

    orch = AgentOrchestrator()
    reqs = orch.store.list_requests(split=args.split)
    plans = [orch.solve_case(r["case_id"], run_id=args.run_id) for r in reqs]
    summary = evaluate_plans(plans, orch, run_id=args.run_id, write_reports=(args.split == "scored"))
    print(
        f"Evaluated {summary['total_cases']} {args.split} cases: "
        f"PASS={summary['passed']} ({summary['pass_rate_pct']}%), FAIL={summary['failed']}"
    )


if __name__ == "__main__":
    main()

"""Unified CLI entry point for Adverity Agent (batch output generation, evaluation, or web server)."""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

CODE_DIR = Path(__file__).resolve().parent
if str(CODE_DIR) not in sys.path:
    sys.path.insert(0, str(CODE_DIR))

from backend.agent.orchestrator import AgentOrchestrator
from backend.config import REPO_ROOT, TRACES_DIR
from backend.exporters.csv_exporter import validate_output_csv, write_output_csv
from evaluation.evaluator import evaluate_plans


def run_batch(split: str, out_path: Path, run_id: str) -> None:
    t0 = time.perf_counter()
    orch = AgentOrchestrator()
    reqs = orch.store.list_requests(split=split)
    plans = []
    for r in reqs:
        plans.append(orch.solve_case(r["case_id"], run_id=run_id))

    write_output_csv(plans, out_path)
    expected_ids = [r["case_id"] for r in reqs]
    validation = validate_output_csv(out_path, expected_case_ids=expected_ids)

    TRACES_DIR.mkdir(parents=True, exist_ok=True)
    (TRACES_DIR / f"{run_id}_plans.json").write_text(
        json.dumps([p.model_dump() for p in plans], indent=2), encoding="utf-8"
    )
    orch.usage.save(TRACES_DIR / f"{run_id}_usage.json")

    eval_summary = evaluate_plans(
        plans, orch, run_id=run_id, write_reports=(split == "scored")
    )
    elapsed = round(time.perf_counter() - t0, 2)
    print(f"Batch run '{run_id}' ({split}, {len(plans)} cases) finished in {elapsed}s")
    print(f"  CSV output: {out_path} | valid={validation['valid']} | rows={validation['row_count']}")
    if not validation["valid"]:
        print(f"  CSV validation errors: {validation['errors']}")
    print(
        f"  Evaluation: PASS={eval_summary['passed']}/{eval_summary['total_cases']} "
        f"({eval_summary['pass_rate_pct']}%), FAIL={eval_summary['failed']}"
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Adverity Agent — Autonomous Marketing Intelligence")
    parser.add_argument("--serve", action="store_true", help="Start FastAPI server on port 8000")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--split", choices=["scored", "sample"], default="scored")
    parser.add_argument("--case", default=None, help="Solve a single case_id and print JSON")
    parser.add_argument("--out", default=str(REPO_ROOT / "output.csv"))
    parser.add_argument("--run-id", default="scored_final_run")
    args = parser.parse_args()

    if args.serve:
        import uvicorn

        uvicorn.run("backend.api.app:app", host=args.host, port=args.port, reload=False)
        return

    if args.case:
        orch = AgentOrchestrator()
        plan = orch.solve_case(args.case, run_id="single_cli")
        print(json.dumps(plan.model_dump(), indent=2, ensure_ascii=False))
        return

    run_batch(args.split, Path(args.out), args.run_id)


if __name__ == "__main__":
    main()

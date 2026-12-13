"""Unified CLI entry point for Adverity Agent (batch output generation, evaluation, or web server)."""
from __future__ import annotations

import argparse
import asyncio
import json
import sys
from pathlib import Path

CODE_DIR = Path(__file__).resolve().parent
if str(CODE_DIR) not in sys.path:
    sys.path.insert(0, str(CODE_DIR))

from backend.agent.orchestrator import AgentOrchestrator
from backend.config import REPO_ROOT


def run_batch(split: str, out_path: Path) -> None:
    """Generate and download the result through the same FastAPI endpoints used by the UI."""
    from httpx import ASGITransport, AsyncClient
    from backend.api.app import app

    async def execute() -> dict[str, object]:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://localhost") as api:
            response = await api.post("/api/runs", json={
                "split": split,
                "export_to_root": split == "scored",
                "auto_evaluate": True,
                "wait_for_completion": True,
            })
            response.raise_for_status()
            report = response.json()
            if report["status"] != "completed":
                raise RuntimeError(report.get("error") or f"Batch ended as {report['status']}.")
            download = await api.get(f"/api/runs/{report['run_id']}/export")
            download.raise_for_status()
            if split != "scored" or out_path.resolve() != (REPO_ROOT / "output.csv").resolve():
                out_path.parent.mkdir(parents=True, exist_ok=True)
                out_path.write_bytes(download.content)
            return report

    result = asyncio.run(execute())
    print(f"API run {result['run_id']} generated {result['completed']} {split} cases in {result['elapsed_s']}s.")
    print(f"  CSV output: {out_path}")
    print(f"  Evaluation: PASS={result['passed']}/{result['total']} FAIL={result['failed']}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Adverity Agent — Autonomous Marketing Intelligence")
    parser.add_argument("--serve", action="store_true", help="Start FastAPI server on port 8000")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--split", choices=["scored", "sample"], default="scored")
    parser.add_argument("--case", default=None, help="Solve a single case_id and print JSON")
    parser.add_argument("--out", type=Path, help="Export path (defaults to output.csv or sample_output_run.csv).")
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

    out_path = args.out or REPO_ROOT / ("output.csv" if args.split == "scored" else "sample_output_run.csv")
    run_batch(args.split, out_path)


if __name__ == "__main__":
    main()

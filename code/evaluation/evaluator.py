"""Phase 17: Independent Evaluation Runner & Report Generators (evaluation.md & usage_report.md)."""
from __future__ import annotations

import json
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import Any

from backend.agent.orchestrator import AgentOrchestrator
from backend.config import EVALUATION_DIR, TRACES_DIR
from backend.providers.usage import UsageTracker
from backend.schemas.models import DecisionPlan


def evaluate_plans(
    plans: list[DecisionPlan],
    orch: AgentOrchestrator,
    *,
    run_id: str,
    write_reports: bool = True,
) -> dict[str, Any]:
    """Runs IndependentEvaluator on every DecisionPlan and writes evaluation.md + usage_report.md."""
    results: list[dict[str, Any]] = []
    pass_count = 0
    fail_count = 0
    uncertain_count = 0

    for plan in plans:
        verdict, checks = orch.evaluator.evaluate(plan)
        if verdict == "PASS":
            pass_count += 1
        elif verdict == "FAIL":
            fail_count += 1
        else:
            uncertain_count += 1
        failed = [c for c in checks if not c.passed]
        results.append(
            {
                "case_id": plan.case_id,
                "campaign_id": plan.campaign_id,
                "verdict": verdict,
                "checks_passed": sum(1 for c in checks if c.passed),
                "checks_total": len(checks),
                "repair_attempts": plan.repair_attempts,
                "allocated_usd": round(sum(float(a.get("allocation_usd", 0.0)) for a in plan.allocations), 2),
                "unallocated_usd": plan.unallocated_budget_usd,
                "failed_details": [f"{c.check_name}: {c.detail}" for c in failed],
                "summary": "; ".join(f"{c.check_name}=PASS" if c.passed else f"{c.check_name}=FAIL({c.detail})" for c in checks),
            }
        )

    usage_summary = orch.usage.summarize(num_requests=len(plans), run_id=run_id)
    summary = {
        "run_id": run_id,
        "total_cases": len(plans),
        "passed": pass_count,
        "failed": fail_count,
        "uncertain": uncertain_count,
        "pass_rate_pct": round((pass_count / max(1, len(plans))) * 100.0, 2),
        "usage": usage_summary,
        "cases": results,
    }

    if write_reports:
        EVALUATION_DIR.mkdir(parents=True, exist_ok=True)
        with TemporaryDirectory(dir=EVALUATION_DIR, prefix=".report-") as staging:
            verdict_path = Path(staging) / "evaluation.md"
            usage_path = Path(staging) / "usage_report.md"
            _write_evaluation_md(verdict_path, summary)
            _write_usage_md(usage_path, usage_summary, run_id=run_id)
            verdict_path.replace(EVALUATION_DIR / verdict_path.name)
            usage_path.replace(EVALUATION_DIR / usage_path.name)
        TRACES_DIR.mkdir(parents=True, exist_ok=True)
        (TRACES_DIR / f"{run_id}_eval.json").write_text(
            json.dumps(summary, indent=2), encoding="utf-8"
        )

    return summary


def _write_evaluation_md(path: Path, summary: dict[str, Any]) -> None:
    lines = [
        "# Adverity Agent — Independent Evaluation Report",
        "",
        f"- **Run ID:** `{summary['run_id']}`",
        f"- **Total Scored Cases Evaluated:** {summary['total_cases']}",
        f"- **PASS:** {summary['passed']} ({summary['pass_rate_pct']}%)",
        f"- **FAIL:** {summary['failed']}",
        f"- **UNCERTAIN:** {summary['uncertain']}",
        "",
        "> **Note:** This report reflects the internal independent evaluator reconstructing raw SQLite evidence, temporal cutoffs, creative clearances, constraints, and budget reconciliation. It is not the external HackerRank judge.",
        "",
        "## Per-Case Verdicts",
        "",
        "| Case ID | Campaign | Verdict | Checks | Repairs | Allocated (USD) | Unallocated (USD) | Verification Detail |",
        "| --- | --- | --- | --- | --- | --- | --- | --- |",
    ]
    for r in summary["cases"]:
        detail = r["summary"].replace("|", "/")
        lines.append(
            f"| {r['case_id']} | {r['campaign_id']} | **{r['verdict']}** | {r['checks_passed']}/{r['checks_total']} | {r['repair_attempts']} | {r['allocated_usd']} | {r['unallocated_usd']} | {detail} |"
        )
    path.write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")


def _write_usage_md(path: Path, usage: dict[str, Any], *, run_id: str) -> None:
    inference_calls = sum(b["calls"] for b in usage.get("by_model", []) if b["provider"] != "local")
    engine_steps = usage["total_calls"] - inference_calls
    lines = [
        "# Adverity Agent — Token Usage and Cost Report",
        "",
        f"- **Run ID:** `{run_id}`",
        f"- **Requests Processed:** {usage['requests_count']}",
        f"- **External or local-model inference calls:** {inference_calls}",
        f"- **Deterministic tool steps:** {engine_steps}",
        f"- **Input Tokens:** {usage['input_tokens']}",
        f"- **Output Tokens:** {usage['output_tokens']}",
        f"- **Cached Tokens:** {usage['cached_tokens']}",
        f"- **Total Tokens:** {usage['total_tokens']}",
        f"- **Average Tokens per Request:** {usage['avg_tokens_per_request']}",
        f"- **Total Retries:** {usage['total_retries']}",
        f"- **Estimated Total Inference Cost (USD):** ${usage['estimated_total_cost_usd']:.6f}",
        f"- **Estimated Cost per Request (USD):** ${usage['estimated_cost_per_request_usd']:.6f}",
        "",
        "## Per-Model / Engine Breakdown",
        "",
        "| Provider | Model / Engine | Calls | Input Tokens | Output Tokens | Cached Tokens | Total Tokens | Retries | Avg Latency (ms) | Est. Cost (USD) |",
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ]
    for b in usage.get("by_model", []):
        lines.append(
            f"| {b['provider']} | `{b['model']}` | {b['calls']} | {b['input_tokens']} | {b['output_tokens']} | {b['cached_tokens']} | {b['total_tokens']} | {b['retries']} | {b['avg_latency_ms']} | ${b['estimated_cost_usd']:.6f} |"
        )
    lines.extend(
        [
            "",
            "## Pricing Assumptions & Efficiency Notes",
            "- All numeric calculations, SQLite temporal evidence retrieval, constraint optimization (SciPy MILP/LP), creative media inspection (FFmpeg + Pillow + WinRT OCR), and independent verification execute deterministically in Python (`local/deterministic-engine`, $0.00 token cost).",
            "- Workspace follow-up routing can use an optional provider. The scored generation and evaluator use the deterministic local tools.",
            "- Zero fabricated token counts or costs are reported.",
        ]
    )
    path.write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")

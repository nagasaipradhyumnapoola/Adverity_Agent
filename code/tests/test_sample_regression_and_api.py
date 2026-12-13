"""37-sample regression tests, CSV contract tests, and FastAPI endpoint tests."""
from __future__ import annotations

import csv
import json
import sys
from pathlib import Path

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from backend.api.app import app
from backend.config import DATASET_DIR
from backend.exporters.csv_exporter import validate_output_csv, write_output_csv


def test_all_37_samples_match_gold_allocations_and_pass_evaluator(tmp_path: Path) -> None:
    from backend.agent.orchestrator import AgentOrchestrator

    orch = AgentOrchestrator()
    with (DATASET_DIR / "sample_output.csv").open("r", encoding="utf-8") as f:
        gold = {r["case_id"]: r for r in csv.DictReader(f)}

    plans = []
    for cid, g in gold.items():
        plan = orch.solve_case(cid, run_id="pytest_sample_37")
        plans.append(plan)
        assert plan.verification_verdict == "PASS", f"{cid} failed verification"
        g_allocs = {(a["ad_variant_id"], a["scope"]["scope_id"]): float(a["allocation_usd"]) for a in json.loads(g["allocations_json"])}
        p_allocs = {(a["ad_variant_id"], a["scope"]["scope_id"]): float(a["allocation_usd"]) for a in plan.allocations}
        assert p_allocs == g_allocs, f"{cid} allocation mismatch: {p_allocs} != {g_allocs}"
        assert abs(float(plan.unallocated_budget_usd) - float(g["unallocated_budget_usd"])) < 1e-3

    csv_out = tmp_path / "sample_check.csv"
    write_output_csv(plans, csv_out)
    val = validate_output_csv(csv_out, expected_case_ids=list(gold.keys()))
    assert val["valid"] is True, val["errors"]
    assert val["row_count"] == 37


def test_fastapi_endpoints() -> None:
    client = TestClient(app)
    assert client.get("/api/health").status_code == 200
    ds = client.get("/api/dataset/status")
    assert ds.status_code == 200
    assert ds.json()["scored_cases_count"] == 500
    assert ds.json()["sample_cases_count"] == 37

    r_solve = client.post("/api/cases/case_01/solve", json={})
    assert r_solve.status_code == 200
    data = r_solve.json()
    assert data["verification_verdict"] == "PASS"
    assert len(data["trace"]) >= 6

    r_opt = client.post("/api/optimize", json={"case_id": "case_01", "budget_usd": 300})
    assert r_opt.status_code == 200
    assert r_opt.json()["simulated"]["budget_usd"] == 300

    r_q = client.post("/api/agent/query", json={"case_id": "case_01", "question": "Why was the cheapest Boston ad rejected?"})
    assert r_q.status_code == 200
    assert "ad_13" in r_q.json()["answer"]

    r_ev = client.get("/api/evidence/secondary-report_02")
    assert r_ev.status_code == 200
    assert r_ev.json()["source_type"] == "secondary_report"

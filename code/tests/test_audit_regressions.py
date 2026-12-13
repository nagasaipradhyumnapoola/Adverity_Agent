"""Focused regression tests for defects found in the submission audit."""
from pathlib import Path
import sys

from fastapi.testclient import TestClient

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from backend.agent.orchestrator import AgentOrchestrator
from backend.api.app import app
from backend.config import Settings
from backend.intelligence.experiments import is_delivery_refill_contaminated
from backend.providers.llm import ModelProvider


def test_refill_language_in_a_control_does_not_discard_control():
    control = "Main control delivery. The late delivery never used the first-install assignment roster."
    refill = "Refill delivery under the treatment label. The late delivery never used the first-install assignment roster."
    assert is_delivery_refill_contaminated([{"assignment_method": control}]) == (False, False)
    assert is_delivery_refill_contaminated([{"assignment_method": refill}]) == (True, False)
    plan = AgentOrchestrator().solve_case("case_219")
    compared = next(c for c in plan.comparisons if c["status"] == "analyzed")
    assert [r["delivery_ids"] for r in compared["arm_results"]] == [["delivery_539"], ["delivery_540"]]
    assert not any(m["scope"]["scope_id"] == "scope_139" for m in plan.decision_metrics)


def test_signed_experiment_result_can_miss_the_requested_date():
    plan = AgentOrchestrator().solve_case("case_426")
    proposed = next(c for c in plan.comparisons if c["status"] == "proposed")
    assert proposed["estimated_cost_usd"] == 46
    assert proposed["fits_budget"] is True
    assert proposed["result_date"] == "2026-12-14"
    assert proposed["test_deadline"] == "2026-12-13"
    assert proposed["fits_deadline"] is False


def test_api_override_verification_and_publish_scope():
    with TestClient(app) as client:
        plan = client.post("/api/cases/case_01/solve", json={"override_budget_usd": 200}).json()
        assert plan["budget_usd"] == 200
        assert plan["verification_verdict"] == "PASS"
        targeted = client.post("/api/runs", json={
            "split": "scored", "case_ids": ["case_01"], "export_to_root": True,
        })
        assert targeted.status_code == 400
        run = client.post("/api/runs", json={
            "split": "sample", "case_ids": ["case_01"], "wait_for_completion": True,
        }).json()
        assert run["status"] == "completed" and run["completed"] == 1
        assert client.get(f"/api/runs/{run['run_id']}/export").status_code == 200


def test_optional_provider_routes_only_a_grounded_followup(monkeypatch):
    settings = Settings(provider="ollama", enable_llm_synthesis=True)
    agent = AgentOrchestrator(settings=settings)
    attempts = []

    def simulated_provider(self, **payload):
        attempts.append(payload)
        return {"topic": "budget"}

    monkeypatch.setattr(ModelProvider, "complete_json", simulated_provider)
    result = agent.answer_followup("case_01", "Where is the rest?")
    assert attempts and "Classify" in attempts[0]["system_prompt"]
    assert result["answer"].startswith("Unallocated budget is")
    assert result["plan"]["trace"][-1]["tool_name"] == "model_classify_followup"


def test_anthropic_harness_token_is_not_read_as_campaign_credential():
    settings = Settings(anthropic_api_key="", provider="anthropic", enable_llm_synthesis=True)
    assert ModelProvider(settings).detect_available_provider() is None
    assert "anthropic_key_hint" not in settings.provider_status()

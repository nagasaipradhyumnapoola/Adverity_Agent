"""Phase 12: FastAPI Backend + SSE Streaming + Batch Run Infrastructure."""
from __future__ import annotations

import asyncio
import hashlib
import re
from datetime import date
import json
import time
import uuid
from pathlib import Path
from typing import Any, Literal

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from backend.agent.orchestrator import AgentOrchestrator
from backend.config import CACHE_DIR, CODE_DIR, DATASET_DIR, REPO_ROOT, TRACES_DIR, get_settings
from backend.exporters.csv_exporter import validate_output_csv, write_output_csv
from backend.intelligence.experiments import build_proposed_experiment
from backend.optimization.solver import solve_allocation
from evaluation.evaluator import evaluate_plans

app = FastAPI(
    title="Adverity Agent API",
    description="Autonomous Marketing Intelligence, Root-Cause Investigation & Capital Allocation System",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://127.0.0.1:5173", "http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Shared unified orchestrator
orch = AgentOrchestrator()
RUNS: dict[str, dict[str, Any]] = {}


def _load_persisted_runs() -> None:
    TRACES_DIR.mkdir(parents=True, exist_ok=True)
    for p in sorted(TRACES_DIR.glob("run_*.json")):
        if not re.fullmatch(r"run_[0-9a-f]{10}\.json", p.name):
            continue
        try:
            data = json.loads(p.read_text(encoding="utf-8"))
            rid = data.get("run_id")
            if rid and data.get("status") in {"completed", "cancelled", "failed"} and "total" in data:
                export = TRACES_DIR / f"{rid}_output.csv"
                data["csv_path"] = str(export) if export.is_file() else None
                RUNS[rid] = data
        except Exception:
            pass


_load_persisted_runs()


class SolveRequest(BaseModel):
    override_as_of: date | None = None
    override_budget_usd: float | None = Field(default=None, ge=0, allow_inf_nan=False)


class AgentQueryRequest(BaseModel):
    case_id: str
    question: str


class OptimizeRequest(BaseModel):
    case_id: str
    budget_usd: float | None = Field(default=None, ge=0, allow_inf_nan=False)
    secondary_limit_pct: float | None = Field(default=None, ge=0, le=100, allow_inf_nan=False)
    secondary_operator: Literal["<=", "<", ">=", ">", "=", "=="] | None = None
    excluded_ad_ids: list[str] = Field(default_factory=list)
    excluded_scope_ids: list[str] = Field(default_factory=list)


class CreativeAnalyzeRequest(BaseModel):
    ad_id: str
    delivery_id: str | None = None
    as_of: date | None = None


class ExperimentDesignRequest(BaseModel):
    case_id: str
    budget_per_arm_usd: float | None = Field(default=None, ge=0, allow_inf_nan=False)
    setup_fee_usd: float | None = Field(default=None, ge=0, allow_inf_nan=False)
    test_deadline: date | None = None


class CreateRunRequest(BaseModel):
    split: Literal["sample", "scored", "custom"] = "sample"
    case_ids: list[str] | None = None
    auto_evaluate: bool = True
    export_to_root: bool = False
    wait_for_completion: bool = False


class SettingsUpdateRequest(BaseModel):
    provider: Literal["auto", "anthropic", "openai", "gemini", "ollama", "deterministic"] | None = None
    enable_llm_synthesis: bool | None = None
    reasoning_model: str | None = None
    extraction_model: str | None = None
    multimodal_model: str | None = None
    anthropic_api_key: str | None = None
    openai_api_key: str | None = None
    gemini_api_key: str | None = None
    clear_anthropic_key: bool = False
    clear_openai_key: bool = False
    clear_gemini_key: bool = False
    ollama_base_url: str | None = None
    max_concurrency: int | None = None
    token_budget: int | None = None
    cost_budget_usd: float | None = Field(default=None, ge=0, allow_inf_nan=False)
    cache_enabled: bool | None = None
    persist_to_local_env: bool = False


class CsvUploadRequest(BaseModel):
    csv_text: str


@app.get("/api/health")
def health() -> dict[str, Any]:
    return {"status": "ok", "service": "adverity-agent", "version": orch.settings.version}


@app.get("/api/dataset/status")
def dataset_status() -> dict[str, Any]:
    sample = orch.store.list_requests(split="sample")
    scored = orch.store.list_requests(split="scored")
    custom = orch.store.list_requests(split="custom")
    campaigns = orch.store.list_campaigns()
    media_assets = orch.creative.media_index.get("assets", {})
    out_csv = REPO_ROOT / "output.csv"
    csv_val = validate_output_csv(out_csv) if out_csv.exists() else {"valid": False, "row_count": 0}
    return {
        "dataset_dir": str(DATASET_DIR),
        "campaigns_count": len(campaigns),
        "sample_cases_count": len(sample),
        "scored_cases_count": len(scored),
        "custom_cases_count": len(custom),
        "indexed_media_assets": len(media_assets),
        "sqlite_databases": orch.store.get_database_inventory(),
        "output_csv_exists": out_csv.exists(),
        "output_csv_valid": csv_val["valid"],
        "output_csv_rows": csv_val["row_count"],
        "scored_verification": next(
            ({"passed": run["evaluation"]["passed"], "total": run["total"]}
             for run in reversed(list(RUNS.values()))
             if run.get("status") == "completed" and run.get("split") == "scored"
             and run.get("total") == len(scored) and run.get("evaluation")),
            None,
        ),
    }


@app.post("/api/dataset/reload")
def reload_dataset() -> dict[str, Any]:
    counts = orch.store.reload()
    return {"reloaded": counts, "status": dataset_status()}


@app.post("/api/dataset/upload-requests")
def upload_custom_requests(body: CsvUploadRequest) -> dict[str, Any]:
    try:
        ids = orch.store.import_csv_requests(body.csv_text, split="custom")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid request CSV schema: {exc}")
    if not ids:
        raise HTTPException(status_code=400, detail="No valid request rows with case_id found in CSV.")
    return {"loaded_count": len(ids), "case_ids": ids, "split": "custom"}


@app.get("/api/campaigns")
def list_campaigns() -> list[dict[str, Any]]:
    return orch.store.list_campaigns()


@app.get("/api/campaigns/{campaign_id}")
def get_campaign(campaign_id: str) -> dict[str, Any]:
    brief = orch.store.get_brief(campaign_id)
    if not brief["content"]:
        raise HTTPException(status_code=404, detail=f"Campaign not found: {campaign_id}")
    ads = [a.model_dump() for a in orch.store.get_campaign_ads(campaign_id, include_peer=True)]
    cases = [r for r in orch.store.list_requests() if r["campaign_id"] == campaign_id]
    return {"brief": brief, "ads": ads, "cases": cases}


@app.get("/api/cases")
def list_cases(
    split: str | None = Query(default=None),
    campaign_id: str | None = Query(default=None),
    search: str | None = Query(default=None),
) -> list[dict[str, Any]]:
    rows = orch.store.list_requests(split=split)
    if campaign_id:
        rows = [r for r in rows if r["campaign_id"] == campaign_id]
    if search:
        sl = search.lower()
        rows = [
            r
            for r in rows
            if sl in r["case_id"].lower()
            or sl in r["campaign_id"].lower()
            or sl in r["question"].lower()
            or sl in r["objective"].lower()
        ]
    return rows


@app.get("/api/cases/{case_id}")
def get_case(case_id: str) -> dict[str, Any]:
    try:
        req, split = orch.store.get_request(case_id)
    except KeyError:
        raise HTTPException(status_code=404, detail=f"Case not found: {case_id}")
    brief = orch.store.get_brief(req.campaign_id)
    scopes = [s.model_dump() for s in orch.store.get_case_scopes(case_id)]
    ads = [a.model_dump() for a in orch.store.get_campaign_ads(req.campaign_id, include_peer=True)]
    return {"split": split, "request": req.model_dump(), "brief": brief, "scopes": scopes, "ads": ads}


@app.post("/api/cases/{case_id}/solve")
def solve_case_endpoint(case_id: str, body: SolveRequest | None = None) -> dict[str, Any]:
    try:
        plan = orch.solve_case(
            case_id,
            run_id="api_solve",
            override_as_of=body.override_as_of.isoformat() if body and body.override_as_of else None,
            override_budget_usd=body.override_budget_usd if body else None,
        )
        return plan.model_dump()
    except KeyError:
        raise HTTPException(status_code=404, detail=f"Case not found: {case_id}")


@app.post("/api/agent/query")
def agent_query(body: AgentQueryRequest) -> dict[str, Any]:
    try:
        return orch.answer_followup(body.case_id, body.question)
    except KeyError:
        raise HTTPException(status_code=404, detail=f"Case not found: {body.case_id}")


@app.post("/api/optimize")
def optimize_whatif(body: OptimizeRequest) -> dict[str, Any]:
    try:
        plan = orch.solve_case(body.case_id, run_id="whatif_sim")
    except KeyError:
        raise HTTPException(status_code=404, detail=f"Case not found: {body.case_id}")

    sim_intent = plan.intent.model_copy()
    if body.budget_usd is not None:
        sim_intent.budget_usd = body.budget_usd
    if body.secondary_limit_pct is not None:
        sim_intent.secondary_limit_pct = body.secondary_limit_pct
    if body.secondary_operator is not None:
        sim_intent.secondary_operator = body.secondary_operator

    # Re-evaluate candidate eligibility under modified what-if constraints
    from backend.intelligence.finance import check_secondary_limit

    sim_candidates = []
    scopes = {s.scope_id: s for s in orch.store.get_case_scopes(body.case_id)}
    for c in plan.candidates:
        cc = c.model_copy()
        if scopes[cc.scope_id].max_spend_usd is None:
            cc.scope_cap_usd = sim_intent.budget_usd
        if cc.is_indivisible_block and cc.effective_ad_cap_usd is None:
            cc.block_price_usd = sim_intent.budget_usd
        if cc.ad_variant_id in body.excluded_ad_ids or cc.scope_id in body.excluded_scope_ids:
            cc.eligible_for_funding = False
        elif body.secondary_limit_pct is not None or body.secondary_operator is not None:
            sec_ok = (
                check_secondary_limit(
                    cc.secondary.value, sim_intent.secondary_operator, sim_intent.secondary_limit_pct
                )
                if cc.secondary.status == "confirmed"
                else None
            )
            hard_blocks = [
                r for r in cc.rejection_reasons if r not in ("failed_secondary_limit",)
            ]
            cc.eligible_for_funding = (len(hard_blocks) == 0) and (sec_ok is True)
        sim_candidates.append(cc)

    opt = solve_allocation(sim_candidates, sim_intent)
    return {
        "baseline": {
            "budget_usd": plan.budget_usd,
            "allocations": plan.allocations,
            "unallocated_budget_usd": plan.unallocated_budget_usd,
        },
        "simulated": {
            "budget_usd": sim_intent.budget_usd,
            "secondary_operator": sim_intent.secondary_operator,
            "secondary_limit_pct": sim_intent.secondary_limit_pct,
            **opt,
        },
    }


@app.post("/api/creatives/analyze")
def analyze_creative(body: CreativeAnalyzeRequest) -> dict[str, Any]:
    ad = orch.store.get_ad(body.ad_id)
    if not ad:
        raise HTTPException(status_code=404, detail=f"Ad not found: {body.ad_id}")
    cutoff = body.as_of.isoformat() if body.as_of else date.max.isoformat()
    if body.delivery_id:
        delivery = orch.store.get_delivery(body.delivery_id, cutoff)
        if not delivery or delivery.ad_id != body.ad_id:
            raise HTTPException(status_code=404, detail="Delivery is unavailable for that creative at the cutoff.")
        vsegs = orch.store.get_video_segments([body.delivery_id], cutoff)
    else:
        with orch.store.connection("delivery_report.sqlite") as conn:
            dids = [r[0] for r in conn.execute(
                "SELECT delivery_id FROM delivery_report WHERE ad_id = ? AND delivery_date <= ? ORDER BY delivery_id",
                (body.ad_id, cutoff),
            )]
        all_segs = orch.store.get_video_segments(dids, cutoff)
        vsegs = [s for s in all_segs if s["delivery_id"] == all_segs[0]["delivery_id"]] if all_segs else []
    win = (
        (min(int(v["segment_start_ms"]) for v in vsegs), max(int(v["segment_end_ms"]) for v in vsegs))
        if vsegs
        else None
    )
    obs = orch.creative.inspect_ad_media(ad, played_window_ms=win)
    return {
        "ad": ad.model_dump(),
        "observation": obs,
        "video_segments": vsegs,
    }


@app.post("/api/experiments/design")
def design_experiment(body: ExperimentDesignRequest) -> dict[str, Any]:
    try:
        plan = orch.solve_case(body.case_id, run_id="experiment_design")
    except KeyError:
        raise HTTPException(status_code=404, detail=f"Case not found: {body.case_id}")
    sim_intent = plan.intent.model_copy()
    sim_intent.needs_proposed_ab = True
    if body.budget_per_arm_usd is not None:
        sim_intent.test_budget_per_arm_usd = body.budget_per_arm_usd
    if body.setup_fee_usd is not None:
        sim_intent.test_setup_fee_usd = body.setup_fee_usd
    if body.test_deadline:
        sim_intent.test_deadline = body.test_deadline.isoformat()
    prop = build_proposed_experiment(
        intent=sim_intent,
        available_after_rollout_usd=float(plan.unallocated_budget_usd),
        test_specs=[],
        creative_recs=plan.creative_recommendations,
    )
    return {"case_id": body.case_id, "proposed_experiment": prop}


@app.get("/api/evidence/{source_id}")
def get_evidence(source_id: str) -> dict[str, Any]:
    rec = orch.store.get_record_by_id(source_id)
    if rec is None:
        raise HTTPException(status_code=404, detail=f"Evidence record not found: {source_id}")
    return rec


async def _execute_run_async(run_id: str, case_ids: list[str], auto_evaluate: bool, export_to_root: bool) -> None:
    run = RUNS[run_id]
    run["status"] = "running"
    plans = []
    t_start = time.perf_counter()
    TRACES_DIR.mkdir(parents=True, exist_ok=True)
    try:
        for idx, cid in enumerate(case_ids, start=1):
            if run.get("cancel_requested"):
                break
            plan = await asyncio.to_thread(orch.solve_case, cid, run_id=run_id)
            plans.append(plan)
            run["completed"] = idx
            run["passed"] += int(plan.verification_verdict == "PASS")
            run["failed"] += int(plan.verification_verdict == "FAIL")
            run["last_case_id"] = cid
            run["last_verdict"] = plan.verification_verdict
            run["results_summary"].append({
                "case_id": plan.case_id,
                "campaign_id": plan.campaign_id,
                "verdict": plan.verification_verdict,
                "allocated_usd": round(sum(float(a["allocation_usd"]) for a in plan.allocations), 2),
                "unallocated_budget_usd": plan.unallocated_budget_usd,
                "repair_attempts": plan.repair_attempts,
            })
            run["events"].append({
                "type": "case_completed", "completed": idx, "total": len(case_ids),
                "case_id": cid, "verdict": plan.verification_verdict,
            })

        complete = len(plans) == len(case_ids) and not run.get("cancel_requested")
        publish = complete and export_to_root
        if plans:
            plans_file = TRACES_DIR / f"{run_id}_plans.json"
            plans_file.write_text(json.dumps([p.model_dump() for p in plans], indent=2), encoding="utf-8")
            csv_path = TRACES_DIR / f"{run_id}_output.csv"
            write_output_csv(plans, csv_path)
            validation = validate_output_csv(csv_path, [p.case_id for p in plans])
            if not validation["valid"]:
                raise ValueError("Generated CSV failed validation.")
            run["csv_path"] = str(csv_path)
            orch.usage.save(TRACES_DIR / f"{run_id}_usage.json", run_id=run_id)

            if auto_evaluate:
                ev = await asyncio.to_thread(evaluate_plans, plans, orch, run_id=run_id, write_reports=publish)
                run["evaluation"] = {k: ev[k] for k in ("passed", "failed", "pass_rate_pct", "usage")}
            if publish:
                csv_hash = hashlib.sha256(csv_path.read_bytes()).hexdigest()
                final_path = REPO_ROOT / "output.csv"
                stage = REPO_ROOT / f".{run_id}_output.tmp"
                stage.write_bytes(csv_path.read_bytes())
                stage.replace(final_path)
                manifest = {
                    "run_id": run_id,
                    "rows": len(plans),
                    "output_sha256": csv_hash,
                    "evaluation_sha256": hashlib.sha256((CODE_DIR / "evaluation" / "evaluation.md").read_bytes()).hexdigest(),
                    "usage_report_sha256": hashlib.sha256((CODE_DIR / "evaluation" / "usage_report.md").read_bytes()).hexdigest(),
                }
                manifest_path = TRACES_DIR / "submission_run.json"
                tmp_manifest_path = TRACES_DIR / f".{run_id}_manifest.tmp"
                tmp_manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
                tmp_manifest_path.replace(manifest_path)
        run["status"] = "completed" if complete else "cancelled"
    except Exception as exc:
        run["status"] = "failed"
        # Keep internal file paths and provider details out of client-visible run state.
        run["error"] = f"{type(exc).__name__}: Batch generation or evaluation failed."
        import logging
        logging.getLogger(__name__).exception("Batch failed for %s", run_id)
    finally:
        run["elapsed_s"] = round(time.perf_counter() - t_start, 2)
        meta = {k: v for k, v in run.items() if k != "events"}
        (TRACES_DIR / f"{run_id}.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")


@app.post("/api/runs")
async def create_run(body: CreateRunRequest) -> dict[str, Any]:
    if body.case_ids is None:
        cids = [r["case_id"] for r in orch.store.list_requests(split=body.split)]
    else:
        cids = list(dict.fromkeys(body.case_ids))
    if not cids:
        raise HTTPException(status_code=400, detail="No matching cases for run.")
    known = {r["case_id"] for r in orch.store.list_requests()}
    if set(cids) - known:
        raise HTTPException(status_code=404, detail="Run contains unknown case IDs.")
    if body.export_to_root:
        scored = [r["case_id"] for r in orch.store.list_requests(split="scored")]
        if body.split != "scored" or cids != scored or not body.auto_evaluate:
            raise HTTPException(status_code=400, detail="Publishing output.csv requires the full scored split and its evaluation.")
        if any(run.get("publishing") and run["status"] in {"queued", "running"} for run in RUNS.values()):
            raise HTTPException(status_code=409, detail="A full scored export is already in progress.")

    run_id = f"run_{uuid.uuid4().hex[:10]}"
    RUNS[run_id] = {
        "run_id": run_id, "split": body.split, "status": "queued", "total": len(cids), "completed": 0,
        "passed": 0, "failed": 0, "cancel_requested": False, "created_at": time.time(), "elapsed_s": 0.0,
        "results_summary": [], "events": [], "evaluation": None, "publishing": body.export_to_root,
    }
    task = _execute_run_async(run_id, cids, body.auto_evaluate, body.export_to_root)
    if body.wait_for_completion:
        await task
        return get_run(run_id)
    asyncio.create_task(task)
    return {"run_id": run_id, "status": "queued", "total": len(cids)}


@app.get("/api/runs")
def list_runs() -> list[dict[str, Any]]:
    return [
        {k: v for k, v in r.items() if k not in ("events", "results_summary")}
        for r in sorted(RUNS.values(), key=lambda x: x.get("created_at", 0), reverse=True)
    ]


@app.get("/api/runs/{run_id}")
def get_run(run_id: str) -> dict[str, Any]:
    run = RUNS.get(run_id)
    if not run:
        raise HTTPException(status_code=404, detail=f"Run not found: {run_id}")
    return {k: v for k, v in run.items() if k != "events"}


@app.get("/api/runs/{run_id}/events")
async def stream_run_events(run_id: str) -> StreamingResponse:
    if run_id not in RUNS:
        raise HTTPException(status_code=404, detail=f"Run not found: {run_id}")

    async def gen():
        sent = 0
        while True:
            run = RUNS[run_id]
            evts = run.get("events", [])
            while sent < len(evts):
                yield f"data: {json.dumps(evts[sent])}\n\n"
                sent += 1
            if run["status"] in ("completed", "cancelled", "failed"):
                yield f"data: {json.dumps({'type': 'done', 'status': run['status'], 'completed': run['completed'], 'total': run['total']})}\n\n"
                break
            await asyncio.sleep(0.25)

    return StreamingResponse(gen(), media_type="text/event-stream")


@app.post("/api/runs/{run_id}/cancel")
def cancel_run(run_id: str) -> dict[str, Any]:
    run = RUNS.get(run_id)
    if not run:
        raise HTTPException(status_code=404, detail=f"Run not found: {run_id}")
    run["cancel_requested"] = True
    return {"run_id": run_id, "cancel_requested": True}


@app.post("/api/runs/{run_id}/evaluate")
def evaluate_run_endpoint(run_id: str) -> dict[str, Any]:
    if run_id not in RUNS:
        raise HTTPException(status_code=404, detail="Run not found.")
    plans_file = TRACES_DIR / f"{run_id}_plans.json"
    if not plans_file.exists():
        raise HTTPException(status_code=404, detail=f"Plans file not found for run: {run_id}")
    from backend.schemas.models import DecisionPlan

    raw = json.loads(plans_file.read_text(encoding="utf-8"))
    plans = [DecisionPlan(**x) for x in raw]
    summary = evaluate_plans(plans, orch, run_id=run_id, write_reports=False)
    if not summary["usage"]["total_calls"]:
        saved = RUNS[run_id].get("evaluation") or {}
        if saved.get("usage"):
            summary["usage"] = saved["usage"]
    if run_id in RUNS:
        RUNS[run_id]["evaluation"] = {
            "passed": summary["passed"],
            "failed": summary["failed"],
            "pass_rate_pct": summary["pass_rate_pct"],
            "usage": summary["usage"],
        }
    return summary


@app.post("/api/runs/{run_id}/retry-failed")
async def retry_failed_cases(run_id: str) -> dict[str, Any]:
    run = RUNS.get(run_id)
    if not run:
        raise HTTPException(status_code=404, detail=f"Run not found: {run_id}")
    failed_ids = [
        r["case_id"]
        for r in run.get("results_summary", [])
        if r.get("verdict") != "PASS" and r.get("case_id")
    ]
    if not failed_ids:
        return {"retried": 0, "message": "Zero failed cases in this run."}
    new_run = await create_run(
        CreateRunRequest(split="custom", case_ids=failed_ids, auto_evaluate=True, export_to_root=False)
    )
    return {"retried": len(failed_ids), "retry_run": new_run}


@app.post("/api/submission/prepare")
def prepare_submission_package() -> dict[str, Any]:
    from scripts.package_submission import build_code_zip

    from scripts.package_submission import verify_code_zip

    out_csv = REPO_ROOT / "output.csv"
    scored_ids = [r["case_id"] for r in orch.store.list_requests(split="scored")]
    csv_val = validate_output_csv(out_csv, scored_ids)
    if not csv_val["valid"]:
        raise HTTPException(status_code=409, detail="Run the full scored split with evaluation before preparing a submission.")
    try:
        zip_info = verify_code_zip(build_code_zip())
    except (OSError, ValueError) as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return {"output_csv": {"path": str(out_csv), **csv_val}, "code_zip": zip_info}


@app.get("/api/runs/{run_id}/export")
def export_run_csv(run_id: str) -> FileResponse:
    run = RUNS.get(run_id)
    if not run or not run.get("csv_path"):
        raise HTTPException(status_code=404, detail=f"Export CSV not ready for run: {run_id}")
    p = Path(run["csv_path"])
    if not p.exists():
        raise HTTPException(status_code=404, detail="CSV file missing on disk")
    return FileResponse(p, media_type="text/csv", filename=f"{run_id}_output.csv")


@app.get("/api/usage")
def get_usage(run_id: str | None = Query(default=None)) -> dict[str, Any]:
    return orch.usage.summarize(run_id=run_id)


@app.get("/api/settings")
def get_runtime_settings() -> dict[str, Any]:
    return orch.settings.provider_status()


@app.post("/api/settings")
def update_runtime_settings(body: SettingsUpdateRequest) -> dict[str, Any]:
    if body.provider is not None:
        orch.settings.provider = body.provider.strip() or "auto"
    if body.enable_llm_synthesis is not None:
        orch.settings.enable_llm_synthesis = body.enable_llm_synthesis
    if body.reasoning_model is not None and body.reasoning_model.strip():
        orch.settings.reasoning_model = body.reasoning_model.strip()
    if body.extraction_model is not None and body.extraction_model.strip():
        orch.settings.extraction_model = body.extraction_model.strip()
    if body.multimodal_model is not None and body.multimodal_model.strip():
        orch.settings.multimodal_model = body.multimodal_model.strip()
    if body.clear_anthropic_key:
        orch.settings.anthropic_api_key = ""
    elif body.anthropic_api_key and body.anthropic_api_key.strip():
        orch.settings.anthropic_api_key = body.anthropic_api_key.strip()
    if body.clear_openai_key:
        orch.settings.openai_api_key = ""
    elif body.openai_api_key and body.openai_api_key.strip():
        orch.settings.openai_api_key = body.openai_api_key.strip()
    if body.clear_gemini_key:
        orch.settings.gemini_api_key = ""
    elif body.gemini_api_key and body.gemini_api_key.strip():
        orch.settings.gemini_api_key = body.gemini_api_key.strip()
    if body.ollama_base_url is not None and body.ollama_base_url.strip():
        orch.settings.ollama_base_url = body.ollama_base_url.strip()
    if body.max_concurrency is not None:
        orch.settings.max_concurrency = max(1, min(32, body.max_concurrency))
    if body.token_budget is not None:
        orch.settings.token_budget = max(1000, body.token_budget)
    if body.cost_budget_usd is not None:
        orch.settings.cost_budget_usd = max(0.0, body.cost_budget_usd)
    if body.cache_enabled is not None:
        orch.settings.cache_enabled = body.cache_enabled

    if body.persist_to_local_env:
        from dotenv import set_key

        env_path = CODE_DIR / ".env"
        items = {
            "ADVERITY_PROVIDER": orch.settings.provider,
            "ADVERITY_ENABLE_LLM": "1" if orch.settings.enable_llm_synthesis else "0",
            "ADVERITY_REASONING_MODEL": orch.settings.reasoning_model,
            "ADVERITY_TOKEN_BUDGET": str(orch.settings.token_budget),
            "ADVERITY_COST_BUDGET_USD": str(orch.settings.cost_budget_usd),
            "ADVERITY_CACHE_ENABLED": "1" if orch.settings.cache_enabled else "0",
            "OLLAMA_BASE_URL": orch.settings.ollama_base_url,
            "ANTHROPIC_API_KEY": orch.settings.anthropic_api_key,
            "OPENAI_API_KEY": orch.settings.openai_api_key,
            "GEMINI_API_KEY": orch.settings.gemini_api_key,
        }
        for key, value in items.items():
            set_key(env_path, key, str(value), quote_mode="always")

    return orch.settings.provider_status()


# Mount static media & frames
if (DATASET_DIR / "media").exists():
    app.mount("/media", StaticFiles(directory=str(DATASET_DIR / "media")), name="media")
frames_dir = CACHE_DIR / "frames"
frames_dir.mkdir(parents=True, exist_ok=True)
app.mount("/frames", StaticFiles(directory=str(frames_dir)), name="frames")

# Serve built React frontend if available
frontend_dist = CODE_DIR / "frontend" / "dist"
if frontend_dist.exists():
    app.mount("/", StaticFiles(directory=str(frontend_dist), html=True), name="frontend")

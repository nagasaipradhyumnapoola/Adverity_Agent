"""Phase 12: FastAPI Backend + SSE Streaming + Batch Run Infrastructure."""
from __future__ import annotations

import asyncio
import json
import time
import uuid
from pathlib import Path
from typing import Any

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
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Shared unified orchestrator
orch = AgentOrchestrator()
RUNS: dict[str, dict[str, Any]] = {}


def _load_persisted_runs() -> None:
    TRACES_DIR.mkdir(parents=True, exist_ok=True)
    for p in sorted(TRACES_DIR.glob("run_*.json")):
        try:
            data = json.loads(p.read_text(encoding="utf-8"))
            rid = data.get("run_id")
            if rid:
                RUNS[rid] = data
        except Exception:
            pass
    # Also surface CLI scored_final_run evaluation summary if present
    scored_eval = TRACES_DIR / "scored_final_run_eval.json"
    if scored_eval.exists() and "scored_final_run" not in RUNS:
        try:
            ev = json.loads(scored_eval.read_text(encoding="utf-8"))
            RUNS["scored_final_run"] = {
                "run_id": "scored_final_run",
                "split": "scored",
                "status": "completed",
                "total": ev.get("total_cases", 500),
                "completed": ev.get("total_cases", 500),
                "passed": ev.get("passed", 500),
                "failed": ev.get("failed", 0),
                "elapsed_s": 0.0,
                "csv_path": str(REPO_ROOT / "output.csv"),
                "evaluation": {
                    "passed": ev.get("passed", 500),
                    "failed": ev.get("failed", 0),
                    "pass_rate_pct": ev.get("pass_rate_pct", 100.0),
                    "usage": ev.get("usage", {}),
                },
                "results_summary": ev.get("cases", []),
            }
        except Exception:
            pass


_load_persisted_runs()


class SolveRequest(BaseModel):
    override_as_of: str | None = None
    override_budget_usd: float | None = None


class AgentQueryRequest(BaseModel):
    case_id: str
    question: str


class OptimizeRequest(BaseModel):
    case_id: str
    budget_usd: float | None = None
    secondary_limit_pct: float | None = None
    secondary_operator: str | None = None
    excluded_ad_ids: list[str] = Field(default_factory=list)
    excluded_scope_ids: list[str] = Field(default_factory=list)


class CreativeAnalyzeRequest(BaseModel):
    ad_id: str
    delivery_id: str | None = None


class ExperimentDesignRequest(BaseModel):
    case_id: str
    budget_per_arm_usd: float | None = None
    setup_fee_usd: float | None = 0.0
    test_deadline: str | None = None


class CreateRunRequest(BaseModel):
    split: str = "sample"  # sample | scored | custom
    case_ids: list[str] | None = None
    auto_evaluate: bool = True
    export_to_root: bool = False


class SettingsUpdateRequest(BaseModel):
    provider: str | None = None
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
    cost_budget_usd: float | None = None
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
            override_as_of=body.override_as_of if body else None,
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
    for c in plan.candidates:
        cc = c.model_copy()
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
    vsegs = orch.store.get_video_segments([body.delivery_id], "2099-12-31") if body.delivery_id else []
    if not vsegs:
        # Fallback: check any delivery of this ad that has video_segment_metrics
        from backend.evidence.engine import _ro_conn
        dconn = _ro_conn("delivery_report.sqlite")
        dids = [r[0] for r in dconn.execute("SELECT delivery_id FROM delivery_report WHERE ad_id = ?", (body.ad_id,)).fetchall()]
        dconn.close()
        all_segs = orch.store.get_video_segments(dids, "2099-12-31")
        if all_segs:
            first_did = all_segs[0]["delivery_id"]
            vsegs = [s for s in all_segs if s["delivery_id"] == first_did]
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
    plan = orch.solve_case(body.case_id, run_id="experiment_design")
    sim_intent = plan.intent.model_copy()
    sim_intent.needs_proposed_ab = True
    if body.budget_per_arm_usd is not None:
        sim_intent.test_budget_per_arm_usd = body.budget_per_arm_usd
    if body.setup_fee_usd is not None:
        sim_intent.test_setup_fee_usd = body.setup_fee_usd
    if body.test_deadline:
        sim_intent.test_deadline = body.test_deadline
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
    plans: list[Any] = []
    t_start = time.perf_counter()

    for idx, cid in enumerate(case_ids, start=1):
        if run.get("cancel_requested"):
            run["status"] = "cancelled"
            break
        plan = await asyncio.to_thread(orch.solve_case, cid, run_id=run_id)
        plans.append(plan)
        run["completed"] = idx
        run["passed"] += 1 if plan.verification_verdict == "PASS" else 0
        run["failed"] += 1 if plan.verification_verdict == "FAIL" else 0
        run["last_case_id"] = cid
        run["last_verdict"] = plan.verification_verdict
        run["results_summary"].append(
            {
                "case_id": plan.case_id,
                "campaign_id": plan.campaign_id,
                "verdict": plan.verification_verdict,
                "allocated_usd": round(sum(float(a.get("allocation_usd", 0.0)) for a in plan.allocations), 2),
                "unallocated_budget_usd": plan.unallocated_budget_usd,
                "repair_attempts": plan.repair_attempts,
            }
        )
        run["events"].append(
            {
                "type": "case_completed",
                "completed": idx,
                "total": len(case_ids),
                "case_id": cid,
                "verdict": plan.verification_verdict,
            }
        )

    if run["status"] != "cancelled":
        run["status"] = "completed"

    run["elapsed_s"] = round(time.perf_counter() - t_start, 2)
    TRACES_DIR.mkdir(parents=True, exist_ok=True)
    # Persist full plans & traces
    plans_file = TRACES_DIR / f"{run_id}_plans.json"
    plans_file.write_text(
        json.dumps([p.model_dump() for p in plans], indent=2),
        encoding="utf-8",
    )
    csv_path = TRACES_DIR / f"{run_id}_output.csv"
    write_output_csv(plans, csv_path)
    run["csv_path"] = str(csv_path)

    if export_to_root and run["status"] == "completed":
        write_output_csv(plans, REPO_ROOT / "output.csv")

    if auto_evaluate and plans:
        eval_summary = evaluate_plans(
            plans, orch, run_id=run_id, write_reports=(run["split"] == "scored" and export_to_root)
        )
        run["evaluation"] = {
            "passed": eval_summary["passed"],
            "failed": eval_summary["failed"],
            "pass_rate_pct": eval_summary["pass_rate_pct"],
            "usage": eval_summary["usage"],
        }

    meta_copy = {k: v for k, v in run.items() if k != "events"}
    (TRACES_DIR / f"{run_id}.json").write_text(json.dumps(meta_copy, indent=2), encoding="utf-8")


@app.post("/api/runs")
async def create_run(body: CreateRunRequest) -> dict[str, Any]:
    if body.case_ids:
        cids = body.case_ids
    else:
        cids = [r["case_id"] for r in orch.store.list_requests(split=body.split)]
    if not cids:
        raise HTTPException(status_code=400, detail="No matching cases for run.")

    run_id = f"run_{uuid.uuid4().hex[:10]}"
    RUNS[run_id] = {
        "run_id": run_id,
        "split": body.split,
        "status": "queued",
        "total": len(cids),
        "completed": 0,
        "passed": 0,
        "failed": 0,
        "cancel_requested": False,
        "created_at": time.time(),
        "elapsed_s": 0.0,
        "results_summary": [],
        "events": [],
        "evaluation": None,
    }
    asyncio.create_task(_execute_run_async(run_id, cids, body.auto_evaluate, body.export_to_root))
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
            if run["status"] in ("completed", "cancelled"):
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
    plans_file = TRACES_DIR / f"{run_id}_plans.json"
    if not plans_file.exists():
        raise HTTPException(status_code=404, detail=f"Plans file not found for run: {run_id}")
    from backend.schemas.models import DecisionPlan

    raw = json.loads(plans_file.read_text(encoding="utf-8"))
    plans = [DecisionPlan(**x) for x in raw]
    summary = evaluate_plans(plans, orch, run_id=run_id, write_reports=True)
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

    out_csv = REPO_ROOT / "output.csv"
    csv_val = validate_output_csv(out_csv) if out_csv.exists() else {"valid": False, "row_count": 0}
    zip_info = build_code_zip()
    return {
        "output_csv": {"path": str(out_csv), **csv_val},
        "code_zip": zip_info,
    }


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
        env_path = CODE_DIR / ".env"
        lines = [
            f"ADVERITY_PROVIDER={orch.settings.provider}",
            f"ADVERITY_ENABLE_LLM={'1' if orch.settings.enable_llm_synthesis else '0'}",
            f"ADVERITY_REASONING_MODEL={orch.settings.reasoning_model}",
            f"ADVERITY_EXTRACTION_MODEL={orch.settings.extraction_model}",
            f"ADVERITY_MULTIMODAL_MODEL={orch.settings.multimodal_model}",
            f"ADVERITY_MAX_CONCURRENCY={orch.settings.max_concurrency}",
            f"ADVERITY_TOKEN_BUDGET={orch.settings.token_budget}",
            f"ADVERITY_COST_BUDGET_USD={orch.settings.cost_budget_usd}",
            f"ADVERITY_CACHE_ENABLED={'1' if orch.settings.cache_enabled else '0'}",
            f"OLLAMA_BASE_URL={orch.settings.ollama_base_url}",
        ]
        if orch.settings.anthropic_api_key:
            lines.append(f"ANTHROPIC_API_KEY={orch.settings.anthropic_api_key}")
        if orch.settings.openai_api_key:
            lines.append(f"OPENAI_API_KEY={orch.settings.openai_api_key}")
        if orch.settings.gemini_api_key:
            lines.append(f"GEMINI_API_KEY={orch.settings.gemini_api_key}")
        env_path.write_text("\n".join(lines) + "\n", encoding="utf-8")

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

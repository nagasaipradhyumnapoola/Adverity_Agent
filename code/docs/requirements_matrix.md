# Requirements Traceability Matrix — Adverity Agent

Official Challenge: HackerRank Orchestrate December 2026 — *Are the Campaigns Working?*

| ID | Requirement | Official Source | Implementing Component | Test Covering Requirement | Status | Verification Result |
| --- | --- | --- | --- | --- | --- | --- |
| REQ-01 | Read all official docs & keep `dataset/` intact | `AGENTS.md`, `README.md` | Phase 0 audit & read-only SQLite connections | `code/tests/test_evidence_engine.py` | Implemented | Pending test run |
| REQ-02 | Append-only `log.txt` beside `AGENTS.md` in official format | `AGENTS.md` | `log.txt` | Manual & script format check | In progress | Verified initial entries |
| REQ-03 | Solution implemented in `code/` with `python3 code/main.py` entry point | `README.md`, `SUBMISSION.md` | `code/main.py`, `code/backend/` | `code/tests/test_batch_runner.py` | Not started | Pending |
| REQ-04 | Exact `output.csv` at repo root with 8 required columns & 500 scored rows | `problem_statement.md`, `dataset/output_json.md` | `code/backend/exporters/csv_exporter.py` | `code/tests/test_output_contract.py` | Not started | Pending |
| REQ-05 | All `_json` cells are compact JSON arrays; `null` for pending/undefined, `0` for measured zero; UTF-8 LF | `dataset/output_json.md`, `SUBMISSION.md` | `code/backend/exporters/csv_exporter.py` | `code/tests/test_output_contract.py` | Not started | Pending |
| REQ-06 | Strict `as_of` temporal cutoff & reporting authority (no future leakage) | `AGENTS.md`, `problem_statement.md` | `code/backend/evidence/engine.py` | `code/tests/test_temporal_cutoff.py` | Not started | Pending |
| REQ-07 | Scope isolation, eligibility (`allocation_limit_usd`, `is_eligible`), and ad limits | `problem_statement.md` | `code/backend/evidence/engine.py`, `code/backend/optimization/` | `code/tests/test_scope_and_limits.py` | Not started | Pending |
| REQ-08 | Deterministic financial & funnel metrics (rates from aggregated counts, signed net value) | `problem_statement.md` | `code/backend/intelligence/finance.py`, `funnel.py` | `code/tests/test_finance.py` | Not started | Pending |
| REQ-09 | Constraint-aware mathematical budget optimization (obj: cost_per_outcome, max_confirmed_outcomes, net_value, etc.) | `problem_statement.md` | `code/backend/optimization/solver.py` | `code/tests/test_optimizer.py` | Not started | Pending |
| REQ-10 | Multimodal creative inspection (text copy, image visual inspection, FFmpeg video segment inspection) | `problem_statement.md` | `code/backend/intelligence/creative.py` | `code/tests/test_creative.py` | Not started | Pending |
| REQ-11 | Completed A/B test reconstruction & proposed A/B test design with cost/deadline feasibility | `problem_statement.md`, `dataset/output_json.md` | `code/backend/intelligence/experiments.py` | `code/tests/test_experiments.py` | Not started | Pending |
| REQ-12 | Independent evaluator + targeted repair loop across all 500 scored cases | `problem_statement.md` | `code/backend/verification/evaluator.py`, `code/evaluation/main.py` | `code/tests/test_evaluator.py` | Not started | Pending |
| REQ-13 | `evaluation/evaluation.md` (1 verdict per scored `case_id`) & `evaluation/usage_report.md` inside `code.zip` | `README.md`, `SUBMISSION.md` | `code/evaluation/evaluator.py`, `code/backend/providers/usage.py` | `code/tests/test_reports.py` | Not started | Pending |
| REQ-14 | FastAPI backend + React/TypeScript/Vite frontend sharing exact same decision engine & live execution flowchart | User Prompt Phase 11-12 | `code/backend/api/`, `code/frontend/` | Playwright E2E + API pytest | Not started | Pending |
| REQ-15 | Clean packaging: `code.zip`, `output.csv`, `chat_transcript.zip` (`log.txt` + `agent-trace.zip`) without secrets | `SUBMISSION.md`, `agent_trace_instructions.md` | `code/scripts/package_submission.py` | Packaging verification script | Not started | Pending |

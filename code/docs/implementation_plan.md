# Adverity Agent — Phase Plan, Architecture Decisions, and Risk Register

## Phase Tracker
- **Phase 0 (Repo Init & Compliance):** In progress — docs read, `log.txt` initialized, requirements matrix created.
- **Phase 1 (Deep Dataset Intelligence):** Not started — profile all SQLite tables, CSVs, briefs, and media; classify all 500 scored + 37 sample requests.
- **Phase 2 (Harness & System Architecture):** Not started — FastAPI + orchestrator + provider adapter + structured tracing + SQLite cache.
- **Phase 3 (Business Intent Compiler):** Not started — typed contract extraction from `question` + brief + request columns.
- **Phase 4 (Temporal Evidence Engine):** Not started — cutoff-safe SQLite queries, snapshot selection, window maturity, provenance IDs.
- **Phase 5 (Root-Cause Intelligence):** Not started — funnel reconstruction, symptom-to-cause diagnosis, confidence levels.
- **Phase 6 (Financial & Quantitative Intelligence):** Not started — deterministic metrics, cohort aggregation, stress tests, sensitivity, break-even.
- **Phase 7 (Constraint-Aware Capital Allocation):** Not started — MILP/LP/exact optimization per case objective, capacity, discrete/shared caps, what-if simulator.
- **Phase 8 (Multimodal Creative Intelligence):** Not started — text parsing, Pillow/Vision image inspection, FFmpeg frame/segment extraction + `video_segment_metrics`.
- **Phase 9 (Experiment Science & Causal Intelligence):** Not started — completed A/B arm reconstruction, confounding checks, proposed test cost & deadline feasibility, peer benchmarks.
- **Phase 10 (Decision Synthesis & Independent Verification):** Not started — full verifier + targeted repair loop.
- **Phase 11 (Production Website — Adverity Agent):** Not started — Editorial-industrial UI (dark obsidian rail + warm paper/dark mode, Libre Baskerville / Instrument Serif / Inter / JetBrains Mono, attached detective-flowers logo, interactive architecture & tool-calling flowchart, 9 views).
- **Phase 12 (API & Batch Execution Infrastructure):** Not started — 19 REST + SSE endpoints, headless batch runner.
- **Phase 13 (Performance & Efficiency):** Not started — caching, bounded concurrency, usage accounting.
- **Phase 14 (Testing & Adversarial Verification):** Not started — unit, adversarial, 37-sample regression, Playwright E2E.
- **Phase 15-17 (Full Scored Run, Output CSV, Evaluation & Usage Reports):** Not started.
- **Phase 18-21 (Docs, Git History, Packaging & Final Review):** Not started.

## Key Technical Decisions
1. **Deterministic Core + Model-Assisted Semantic Layer:** All metric math, temporal filtering, eligibility filtering, constraint optimization, and CSV serialization run in deterministic Python so calculations are 100% reproducible, auditable, and free of LLM arithmetic hallucination.
2. **Provider-Independent AI Adapter:** Supports Anthropic-compatible (`ANTHROPIC_BASE_URL` / `ANTHROPIC_AUTH_TOKEN`), OpenAI-compatible, Gemini API, or Ollama local models when available, with honest availability detection and explicit tracking of zero vs. real API calls (never fabricating model usage or AI outputs).
3. **Single Unified Engine:** CLI batch runner (`python code/main.py`), FastAPI REST/SSE server, and React frontend all call the exact same `AgentOrchestrator`.

## Known Risks & Mitigations
- **Model Provider Availability:** `ollama list` failed to auto-start in the sandboxed shell and no cloud keys (`OPENAI_API_KEY`, `GEMINI_API_KEY`) are currently configured beyond `ANTHROPIC_BASE_URL=http://localhost:11434`. We will check if Ollama server is running or reachable via HTTP, check `code/.env`, and design our deterministic + LLM-optional/hybrid architecture so deterministic reasoning, multimodal FFmpeg/Pillow metadata + structured analysis, and any available LLM provider work seamlessly and report actual measured usage honestly.
- **Temporal & Scope Traps in Dataset:** Requests deliberately include ineligible high-performing scopes, pending secondary reports arriving after `as_of`, and multiple report snapshots. Mitigation: strict SQL + Python assertions verified against all 37 `sample_output.csv` cases.
- **500-Case Edge Cases:** Requests include zero-budget analytical cases (`budget_usd = 0`), discrete bundles, shared caps, `net_value` with `outcome_value_usd`/`incentive_cost_usd`, strict `<` vs `<=` vs `>=` operators, and peer-ad comparisons. Mitigation: comprehensive Phase 1 profiling of all 500 scored requests + 37 samples.

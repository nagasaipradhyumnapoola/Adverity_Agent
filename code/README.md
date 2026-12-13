# Adverity Agent

**Every marketing decision, backed by evidence.**

Autonomous marketing intelligence, root-cause investigation, multimodal creative verification, and constraint-aware capital allocation system built for **HackerRank Orchestrate — December 2026 (*Are the Campaigns Working?*)**.

> **Branding Notice:** Adverity Agent uses an original visual identity created for this challenge and is not affiliated with any external commercial company.

---

## 1. Project Overview & Business Problem
Marketing agencies face high-stakes capital allocation choices across 30 client campaigns where raw surface metrics (CTR, CPC, or unverified conversion volume) routinely mislead spend:
- An apparently cheap ad may breach a secondary quality/retention guardrail (e.g., 7-day uninstall rate, return rate, or delivery failure rate).
- An attractive report may be **pending** or settled **after** the historical `as_of` cutoff.
- An ad may belong to an **ineligible** scope, a closed market (`max_spend_usd = 0`), or lack **creative clearance** for the reserved placement/video window.
- A/B test arms may have multiple batches (poolable only when disjoint) or confounded multi-element changes.

Adverity Agent investigates the underlying funnel, creative, financial, and experimental evidence available at `as_of` and translates verified findings into mathematically optimal, constraint-compliant capital allocations.

---

## 2. System Architecture

```text
Website (React/Vite) / CLI / Batch Runner
                 |
              FastAPI
                 |
        Agent Orchestrator
                 |
      Business Intent Compiler
                 |
     Temporal Evidence Engine (read-only SQLite <= as_of)
                 |
    +------------+------------+------------+
    |            |            |            |
 Funnel       Finance     Creative    Experiment
Root-Cause    & Stress   (FFmpeg/OCR)  Science
    |            |            |            |
    +------------+------------+------------+
                 |
   Constraint-Aware Optimizer (SciPy MILP/LP & Exact Blocks)
                 |
       Decision Synthesizer
                 |
   Independent Evaluator <---> Targeted Repair Loop (<= 2 retries)
                 |
     output.csv / Website / Evaluation Reports
```

### Key Subsystems
1. **Business Intent Compiler (`code/backend/agent/intent.py`):** Extracts objective (`cost_per_outcome`, `max_confirmed_outcomes`, `net_value`), guardrail operator/limit, discrete/indivisible block rules, dated shared spend caps, per-ad contribution terms, test deadlines, and creative/comparison flags.
2. **Temporal Evidence Engine (`code/backend/evidence/engine.py`):** Queries all 8 SQLite databases in read-only mode (`mode=ro`), enforcing `delivery_date <= as_of`, latest snapshot `reported_on <= as_of`, `ad_limits` `reported_on <= as_of` AND `effective_on <= as_of`, and excluding unapproved next-cycle revisions.
3. **Root-Cause & Financial Intelligence (`code/backend/intelligence/funnel.py`, `finance.py`):** Reconstructs customer journeys, aggregates underlying numerator/denominator counts before computing combined rates, computes signed net contribution, cohort headroom, and +1 adverse-event stress tests.
4. **Multimodal Creative Intelligence (`code/backend/intelligence/creative.py`, `media_inspector.py`):** SHA-256 cached media index built with Pillow (dimensions, brightness, dark/light/color fractions, top-76% crop analysis), FFmpeg (`ffprobe` + timestamped frame extraction over played `video_segment_metrics` windows), and Windows WinRT local OCR (`Windows.Media.Ocr`).
5. **Experiment Science (`code/backend/intelligence/experiments.py`):** Reconstructs completed A/B comparisons, pools multi-delivery arms only when `assignment_method` confirms disjoint subjects, flags confounded multi-variable tests, and checks proposed test budget + delivery/review timeline feasibility (`start_date + ceil(min_recipients / daily_capacity) + review_days`).
6. **Constraint-Aware Optimization (`code/backend/optimization/solver.py`):** Uses `scipy.optimize.milp` for continuous LP allocation (respecting total budget, scope caps, per-ad caps, residual scope capacity, and shared caps) and exact search for indivisible full-budget/block alternatives.
7. **Independent Evaluator & Repair Loop (`code/backend/verification/evaluator.py`, `code/evaluation/evaluator.py`):** Independently re-queries raw SQLite records without trusting agent intermediates, verifying budget reconciliation, eligibility, creative clearances, metric arithmetic, provenance cutoffs, and test feasibility.

---

## 3. Setup & Installation (Windows PowerShell)

```powershell
# From repository root (or inside the directory where code.zip was extracted):
python -m pip install -r code/requirements.txt   # or: python -m pip install -r requirements.txt
```

Optional frontend build (already pre-built into `code/frontend/dist` when Node.js is available):
```powershell
cd code/frontend
npm install
npm run build
```

Optional environment & API key configuration:
- **Deterministic mode (default):** Zero API keys or external inference calls are needed (`ADVERITY_ENABLE_LLM=0`).
- **Server-side API keys via `.env`:** Copy `code/.env.example` to `code/.env` (excluded from Git and `code.zip`) and set `ADVERITY_ENABLE_LLM=1`, `ADVERITY_PROVIDER`, and `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` / `GEMINI_API_KEY` (or `OLLAMA_BASE_URL`).
- **Server-side API keys via Web UI:** Open **Settings -> Server-Side API Keys & Models** in the web interface to configure provider mode, model IDs, token/cost budgets, and password-masked keys directly in server memory (with optional save to untracked local `code/.env`). Keys are never sent back to the browser or packaged in submission archives.
- **Custom Dataset Path:** If `dataset/` resides in a non-default folder, set `ADVERITY_DATASET_DIR`.

---

## 4. Reproducing Scored Output, Evaluation & Website

1. **Generate `output.csv` at repository root + scored traces + evaluation & usage reports (single command):**
   ```powershell
   # From repository root:
   python code/main.py
   # Or directly inside an extracted code.zip folder alongside dataset/:
   python main.py
   ```
   Output files generated:
   - `output.csv` (500 rows, UTF-8, LF, compact JSON)
   - `code/evaluation/evaluation.md` (500/500 per-case verdicts)
   - `code/evaluation/usage_report.md` (actual call, token, latency, and cost report)
   - `code/traces/scored_final_run_plans.json` (full scored execution traces)

2. **Run Independent Evaluator directly:**
   ```powershell
   python code/evaluation/main.py --split scored
   ```

3. **Start the Full-Stack Website & FastAPI Server (`http://127.0.0.1:8000`):**
   ```powershell
   python code/main.py --serve
   ```
   (For hot-reload frontend dev server on port 5173, run `npm run dev` in `code/frontend/` alongside `--serve`.)

4. **Run Automated Test Suite:**
   ```powershell
   python -m pytest code/tests -v
   ```

5. **Package & Validate Clean Submission Archive (`code.zip` & `output.csv`):**
   ```powershell
   python code/scripts/package_submission.py
   ```

---

## 5. How Comparisons, Evaluation & Website Modules Work

- **Completed & Proposed A/B Comparisons:** For completed comparisons in `ab_tests.sqlite`, the experiment analyzer joins assigned deliveries, enforces `reported_on <= as_of`, checks `assignment_method` to verify whether multiple batches cover disjoint subjects (pooling only when safe), flags confounded multi-variable tests instead of assigning false credit to a single creative tag, and reports arm-level outcomes and guardrails. For proposed tests, it isolates the weakest funnel/creative lever (e.g., an opening-shot cut grounded in `video_segment_metrics.sqlite` timestamps), specifies control vs. treatment, fixed variables, and adoption thresholds, and checks both total test cost (`2 * per_arm_media + setup_fee`) against `unallocated_budget_usd` and reporting settlement (`start_date + ceil(min_recipients / daily_capacity) + review_days`) against deadlines—never deducting hypothetical test budgets from rollout `unallocated_budget_usd`.
- **Independent Evaluator & Repair Loop:** `code/backend/verification/evaluator.py` (and batch runner `code/evaluation/main.py`) independently re-queries the raw read-only SQLite databases (`dataset/*.sqlite`) to verify temporal cutoffs, scope eligibility, creative clearances, aggregated count-first financial metrics, MILP/LP constraints, budget reconciliation, comparison math, and CSV JSON contract compliance. Up to 2 targeted repair passes fix detected constraint/arithmetic discrepancies without fabricating results.
- **Interactive Full-Stack Website (`http://127.0.0.1:8000`):** Shares `AgentOrchestrator` via FastAPI (`code/backend/api/app.py`). Features a headerless 6-chapter scrolling case study (`Story`), read-only SQLite dataset inventory (`Overview`), three-panel interactive investigation workspace (`Agent` with Decision/Root-Cause, Budget What-If simulator, Creative & Video scrubber, Experiments Feasibility Lab, Evidence SQLite Provenance), all 30 client briefs + exploratory cutoff override (`Campaigns`), clickable live tool-calling DAG (`Architecture`), CSV uploader + single/batch runner + failure retry + `code.zip` verifier (`Runs & Data`), and runtime settings (`Settings`).

---

## 6. Reproducibility, Usage Accounting & Known Limitations
- **Deterministic Reproducibility:** All numeric calculations, SQLite evidence selection, MILP/LP optimization, creative clearance checks, and CSV serialization are 100% deterministic in Python (`local/deterministic-engine`, `$0.00` token cost).
- **Portable Archive Extraction:** `code/backend/config.py` resolves `dataset/` automatically across `ADVERITY_DATASET_DIR`, repo checkouts (`repo/code` + `repo/dataset`), and extracted `code.zip` folders (`extracted/` + `../dataset` or `./dataset`).
- **Optional LLM Nondeterminism:** If `ADVERITY_ENABLE_LLM=1` is enabled with a remote provider, responses are cached by SHA-256 input/config hash in `code/.cache/llm/`, though remote model updates may introduce variance across uncached runs.
- **Media OCR Dependency:** Local OCR uses Windows `Windows.Media.Ocr.OcrEngine` via PowerShell (`code/scripts/win_ocr.ps1`) and caches results in `code/.cache/media_index.json`; on non-Windows hosts without cached `media_index.json`, OCR falls back to empty text while keeping FFmpeg/Pillow/copy/CTA checks active (cold extraction sample run on Windows verified `37/37 PASS` in `180.75s`).
- **Internal Evaluator Scope:** `evaluation/evaluation.md` reflects internal independent verification against the supplied dataset and rules, not the official external HackerRank judge.

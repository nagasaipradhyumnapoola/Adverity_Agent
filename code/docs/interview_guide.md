# Adverity Agent — HackerRank Orchestrate AI Judge Interview Guide

Use this cheat sheet during the mandatory 30-minute voice interview (Technical Depth & Ownership ~40%, Problem Understanding & Judgment ~25%, Validation & Iteration).

## 1. End-to-End Architecture Story
1. **Typed Business Intent Compiler (`code/backend/agent/intent.py`):** Converts raw request CSV rows + natural-language `question` into a validated `BusinessIntent` (objective, guardrail operator/limit, discrete block flags, dated shared caps, per-ad contribution terms, test deadlines).
2. **Temporal Evidence Engine (`code/backend/evidence/engine.py`):** Queries 8 read-only SQLite databases (`mode=ro`), strictly filtering `delivery_date <= as_of`, latest `outcome_reports`/`secondary_reports` with `reported_on <= as_of`, and `ad_limits` with `reported_on <= as_of` AND `effective_on <= as_of` (rejecting future/next-cycle unapproved revisions).
3. **Domain Intelligence Modules (`code/backend/intelligence/`):**
   - `funnel.py`: Stage drop-offs & root-cause taxonomy (eligibility, zero scope cap, creative clearance, measurement maturity, guardrail breach, post-click fulfillment).
   - `finance.py`: Count-first rate aggregation (never averaging percentages), signed `net_value`, `floor(...)` block projections, cohort headroom (`pp`), and `+1` adverse event stress tests.
   - `creative.py` & `media_inspector.py`: SHA-256 cached index across 88 assets using Pillow pixel/crop stats, FFmpeg played `video_segment_metrics` frame extraction, and local Windows WinRT OCR (`Windows.Media.Ocr`).
   - `experiments.py`: Completed A/B arm pooling (only when `assignment_method` confirms disjoint subjects; contaminated refill blocks excluded), confounding detection, and proposed test budget/deadline feasibility (`start_date + ceil(min_recipients / daily_capacity) + review_days`).
4. **Constraint-Aware Optimizer (`code/backend/optimization/solver.py`):** `scipy.optimize.milp` for continuous LP allocation (budget, scope caps, per-ad caps, residual scope capacity, shared caps) and exact subset search for indivisible full-budget/block alternatives.
5. **Independent Evaluator & Repair Loop (`code/backend/verification/evaluator.py`):** Reconstructs raw SQLite facts without trusting agent intermediates across 6 critical assertions, triggering bounded targeted repair (`<= 2` retries).

## 2. Key Engineering Decisions & Tradeoffs
- **Why Deterministic Core + Optional LLM Layer?** Rule 10 prohibits relying on LLMs for arithmetic. Keeping retrieval, OCR/FFmpeg inspection, financial math, and MILP/LP optimization 100% deterministic guarantees `$0.00` token cost, `<21s` full 500-case runtime, zero arithmetic hallucination, and 100% reproducibility.
- **Root Causes Discovered During Testing:**
  1. `case_scopes.max_spend_usd = None` when `eligible = 1` means uncapped at scope level (`budget_usd`), not `$0` (`case_38`).
  2. Multi-delivery A/B arms in `(scope_id, ad_id)`: disjoint batches (`case_107`, `case_161`) must be pooled by summing counts, whereas contaminated refill blocks (`ab-test_219`, `ab-test_541`, `ab-test_596`) must be excluded.
  3. Same video file served across different trimmed windows (`ad_202` 2.7–6.2s vs `ad_203` 8.7–11.6s; `ad_200` 0.4–4.4s vs `ad_201` 31.7–35.8s) requires inspecting `video_segment_metrics` + frame OCR/pixels at the actual played timestamps.
- **Concrete Case Examples to Cite:**
  - `case_01`: Pending Seattle `ad_12` report settles Jun 8 (`> as_of` Jun 5); Boston `ad_13` breaches 10% uninstalls (`12%`).
  - `case_16` / `case_26`: Ad-level stock cap (`$30` / `$25`) leaves residual scope cap routed to the second-best clearing variant.
  - `case_50` / `case_88`: Single-slot test timeline (`Jan 28 + ceil(15/18) + 2 days = Jan 31`) fits deadline, while `case_88` fails budget (`$50 > $17` balance).

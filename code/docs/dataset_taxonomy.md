# Phase 1 — Deep Dataset Intelligence & Request Taxonomy

## 1. Authoritative Data Sources & Join Keys
All tables reside in `dataset/` and are accessed read-only (`mode=ro`):
- `marketing_requests.csv` (500 rows) & `sample_marketing_requests.csv` (37 rows): Key `case_id`, links to `campaign_briefs/` via `campaign_id` and `case_scopes.sqlite` via `case_id`.
- `case_scopes.sqlite` -> `case_scopes` (1,239 rows): PK `scope_id`. Client scopes have `case_id` and `eligible` in `{0, 1}` with `max_spend_usd`. Peer scopes have `case_id IS NULL` and `eligible IS NULL`.
- `ads.sqlite` -> `ads` (221 rows): PK `ad_id`, `campaign_id`, `ad_copy`, `cta`, `media_path`, `ad_source` (`campaign` | `peer`), `brand`.
- `delivery_report.sqlite` -> `delivery_report` (2,155 rows): PK `delivery_id`, FKs `scope_id`, `ad_id`, plus `delivery_date`, `impressions`, `clicks`, `interactions`, `video_starts`, `spend_usd`.
- `outcome_reports.sqlite` -> `outcome_reports` (4,571 rows): PK `report_id`, FK `delivery_id`, `event`, `stage` (`funnel` | `outcome`), `count`, `reported_on`, `settles_on`, `measurement_definition`. Multiple snapshots exist per `(delivery_id, event)`; authoritative snapshot at `as_of` is the latest row with `reported_on <= as_of`.
- `secondary_reports.sqlite` -> `secondary_reports` (2,193 rows): PK `report_id`, FK `delivery_id`, `metric`, `numerator`, `denominator`, `window_days`, `reported_on`, `settles_on`. `numerator IS NULL` with `settles_on > as_of` indicates `pending`.
- `ad_limits.sqlite` -> `ad_limits` (792 rows): PK `limit_id`, FKs `scope_id`, `ad_id`, `max_spend_usd`, `remaining_capacity`, `effective_on`, `reported_on`, `reason`. Must filter `reported_on <= as_of` AND `effective_on <= as_of` (and parse operational/creative/test-slot/finance rules in `reason`).
- `ab_tests.sqlite` -> `ab_tests` (210 rows): `(comparison_id, arm_id, delivery_id)`, `assignment_method`, `changed_element`, `held_fixed`, `reported_on`. Multi-delivery arms are poolable only when `assignment_method` confirms disjoint subjects/keys.
- `video_segment_metrics.sqlite` -> `video_segment_metrics` (594 rows): PK `segment_report_id`, FK `delivery_id`, `segment_start_ms`, `segment_end_ms`, `playbacks_at_start`, `playbacks_at_end`, `cta_clicks`, `reported_on`. Also defines the exact served playback window when a video was trimmed for a placement.
- `media/` (88 files, 22.33 MB): 60 `.jpg` stills and 28 `.mp4` videos.

## 2. Discovered Request Taxonomy (500 Scored + 37 Sample Cases)
1. **Standard Constraint-Aware Allocation (`cost_per_outcome`, 418 scored):** Minimize cost per qualifying outcome while satisfying `secondary_metric` (`<=` or `>=`), scope eligibility (`eligible = 1`, `max_spend_usd > 0`), and `ad_limits`.
2. **Outcome Maximization (`max_confirmed_outcomes`, 30 scored):** Maximize confirmed outcomes (including indivisible full-block selections where projected outcomes = `floor(block_price * hist_outcomes / hist_spend)`).
3. **Contribution / Net Value Optimization (`net_value`, 52 scored):** Maximize `outcomes * (unit_value - incentive_cost_usd) - spend` (using either CSV `outcome_value_usd` or signed finance contribution terms in `ad_limits.reason`, and handling full-budget mutually exclusive alternatives).
4. **Temporal & Pending Evidence Traps:** Multiple snapshots in `outcome_reports` / `secondary_reports` / `ad_limits` where future-dated (`> as_of`) revisions, next-cycle finance terms, or pending settlements must be excluded.
5. **Shared Caps & Multi-Constraint Allocation:** Market-level / cross-ad shared caps stated in natural language (e.g., `ad_135 + ad_136 <= $110` effective by `as_of`), ad-level stock caps (`$25`/`$30`) leaving residual scope cap for second-best ads.
6. **Creative Clearance & Multimodal Inspection (136 `ad_limits` rows):** Signed trafficking handoffs requiring verification against actual copy, CTA, image OCR/visuals, video served playback window (`video_segment_metrics`), or height crop clearance.
7. **Completed & Proposed A/B Comparisons:** Reconstructing single- or multi-delivery arms, detecting confounded changes (multiple elements varied), and computing test cost (2 arms + setup fee), rollout residual budget fit, and delivery + review result date vs deadline (`start_date + delivery_days + review_days`).
8. **Peer Benchmarks & Creative Ideation:** Evaluating competitor creatives/metrics (`ad_source = 'peer'`) for inspiration while blocking invalid benchmarking (mismatched funnel stage, window, or bundled offers) and never allocating client funds to peer ads.
9. **Sensitivity, Stress-Tests & Zero-Budget Analytical Cases:** Cohort headroom/cushion, +1 adverse event stress tests, reversal dollar impact, and `budget_usd = 0` video-segment/experiment diagnostics.

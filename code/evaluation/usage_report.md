# Adverity Agent — Token Usage and Cost Report

- **Run ID:** `scored_final_run`
- **Requests Processed:** 500
- **Total Tool/Engine/Model Calls:** 5000
- **Input Tokens:** 0
- **Output Tokens:** 0
- **Cached Tokens:** 0
- **Total Tokens:** 0
- **Average Tokens per Request:** 0.0
- **Total Retries:** 0
- **Estimated Total Inference Cost (USD):** $0.000000
- **Estimated Cost per Request (USD):** $0.000000

## Per-Model / Engine Breakdown

| Provider | Model / Engine | Calls | Input Tokens | Output Tokens | Cached Tokens | Total Tokens | Retries | Avg Latency (ms) | Est. Cost (USD) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| local | `deterministic-engine` | 5000 | 0 | 0 | 0 | 0 | 0 | 2.69 | $0.000000 |

## Pricing Assumptions & Efficiency Notes
- All numeric calculations, SQLite temporal evidence retrieval, constraint optimization (SciPy MILP/LP), creative media inspection (FFmpeg + Pillow + WinRT OCR), and independent verification execute deterministically in Python (`local/deterministic-engine`, $0.00 token cost).
- Optional LLM synthesis calls (when an authorized provider key is configured and `ADVERITY_ENABLE_LLM=1`) are tracked per call with content-addressed SHA-256 caching and published per-1M token pricing.
- Zero fabricated token counts or costs are reported.

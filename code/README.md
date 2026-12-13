# Adverity Agent

Adverity Agent recommends which ads and eligible placements to fund in HackerRank Orchestrate’s December 2026 challenge, *Are the Campaigns Working?*.

## Setup

Install Python 3.11 or newer and put `ffmpeg` and `ffprobe` on PATH for video inspection. On Windows the media analyzer uses the built-in WinRT OCR engine through PowerShell. Source images and videos are in the official kickoff release. Set `ADVERITY_DATASET_DIR` to the folder containing the release SQLite databases if it is outside the checkout.

```powershell
# From the extracted code.zip directory
$env:ADVERITY_DATASET_DIR = 'C:\path\to\official\dataset'
python -m pip install -r requirements.txt
python main.py
```

In the repository, install `code/requirements.txt` and run `python code/main.py` from the repository root. The command calls the FastAPI batch and export endpoints in-process, runs all 500 scored requests, and publishes the generated `output.csv` in the repository root or in the parent of the extracted code directory. The same API can also be used from the browser.

The run writes one verdict per case to `evaluation/evaluation.md`, token and cost totals to `evaluation/usage_report.md`, and source-linked per-case traces and usage records to `traces/`. `traces/submission_run.json` binds the scored run ID to the exact output and Markdown reports by SHA-256. The code packager checks that linkage before building the ZIP.

## Verification commands

```powershell
python main.py --split sample --out sample_output_run.csv
python -m pytest tests -v
python evaluation/main.py --split scored
python scripts/package_submission.py
```

The standalone evaluation command prints its results. The full scored API run generates the submission reports and records.

For the browser UI, build the web client once and then serve FastAPI. The submission archive contains frontend source and its dependency lock, so build it after extracting.

```powershell
npm --prefix frontend ci
npm --prefix frontend run build
python main.py --serve
```

Open `http://127.0.0.1:8000`. The Workspace, evidence inspector, optimization simulator, experiments and Runs & Data all use the same backend.

## Decision and evaluation

- The evidence tools retrieve the campaign brief, matching ad and scope, dated delivery and outcome records, and the reported and effective spend limits visible at `as_of`.
- The finance module counts confirmed qualifying events, computes weighted secondary rates from raw counts, and applies scope, capacity, ad and shared spend caps. The optimizer considers signed block bookings and leaves unsupported spend unallocated.
- The creative tools inspect written copy, CTA, images, and frames in the played window. Some clearance policies use release-specific rules and filename or color cues. OCR can miss a text label or a visual detail, so reproduce the scored media path with Windows OCR and FFmpeg available.
- The comparison tool reconstructs each published arm. It pools deliveries only with disjoint assignment evidence and keeps overlapping, unlinked or expanded refill cohorts out of the randomized comparison. A proposed test uses post-rollout funds and signed delivery and reporting time where the request supplies them.
- The internal evaluator re-queries evidence to check case budgets, allowed placements, dated evidence, numeric metrics and comparison support. The worked sample plans are useful for cross-checking and the local verdicts do not represent official HackerRank scores.

## Models and reproducibility

The scored pipeline uses SQLite, deterministic Python tools, FFmpeg/Pillow/WinRT OCR, and SciPy optimization. It makes zero generative-model calls and consumes zero model tokens. The frontend’s optional provider classifies workspace follow-up questions under `ADVERITY_ENABLE_LLM=1`; checked evidence supplies the answer. The provider is optional and its credentials belong in process environment variables or the excluded local `.env`. Copy `.env.example` for the list of settings. Optional provider availability and wording may vary. The scored run remains independent of the follow-up model.

The provided dataset is distributed separately from `code.zip`.

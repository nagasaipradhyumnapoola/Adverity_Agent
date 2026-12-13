"""Compare sample_output.csv vs our generated plans across all 8 columns & inspect 500 scored sub-questions."""
from __future__ import annotations

import csv
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from backend.agent.orchestrator import AgentOrchestrator
from backend.config import DATASET_DIR


def main() -> None:
    with (DATASET_DIR / "marketing_requests.csv").open("r", encoding="utf-8") as f:
        reqs = list(csv.DictReader(f))

    # Check exact sub-question types in 500 scored cases
    patterns = {
        "video_or_timestamp": lambda q: any(k in q.lower() for k in ["timestamp", "video", "opening", "segment", "window"]),
        "image_or_still": lambda q: any(k in q.lower() for k in ["image", "still", "photo", "cover", "render", "crop", "colorway"]),
        "copy_or_language": lambda q: any(k in q.lower() for k in ["copy", "caption", "wording", "sentence", "telugu", "english"]),
        "completed_ab": lambda q: any(k in q.lower() for k in ["completed", "trial", "comparison", "test established", "arm"]),
        "proposed_ab_or_test": lambda q: any(k in q.lower() for k in ["propose", "follow-up", "a/b", "test ", "experiment", "deadline", "slot"]),
        "peer_benchmark": lambda q: any(k in q.lower() for k in ["peer", "competitor", "meesho", "new balance", "anker", "reference extract"]),
        "stress_or_sensitivity": lambda q: any(k in q.lower() for k in ["stress", "one more", "second", "reversed", "cushion", "headroom", "additional"]),
        "discrete_block": lambda q: any(k in q.lower() for k in ["block", "indivisible", "full-budget", "no partial"]),
        "shared_cap": lambda q: "shared cap" in q.lower() or "shared spend" in q.lower(),
        "net_value_incentive": lambda q: "contribution" in q.lower() or "incentive" in q.lower(),
    }
    for name, fn in patterns.items():
        m = [r["case_id"] for r in reqs if fn(r["question"])]
        print(f"500 scored -> {name:24s}: {len(m):3d} cases (e.g. {m[:4]})")

    # Compare our sample outputs vs gold sample_output.csv on creative_recommendations & comparisons presence
    orch = AgentOrchestrator()
    with (DATASET_DIR / "sample_output.csv").open("r", encoding="utf-8") as f:
        gold = {r["case_id"]: r for r in csv.DictReader(f)}

    cre_presence_diff = []
    comp_presence_diff = []
    for cid, g in gold.items():
        p = orch.solve_case(cid, run_id="audit_37")
        g_cre = json.loads(g["creative_recommendations_json"])
        g_comp = json.loads(g["comparisons_json"])
        if bool(g_cre) != bool(p.creative_recommendations):
            cre_presence_diff.append((cid, len(g_cre), len(p.creative_recommendations)))
        if len(g_comp) != len(p.comparisons):
            comp_presence_diff.append((cid, [x["status"] for x in g_comp], [x["status"] for x in p.comparisons]))

    print(f"\nSample 37 presence diff -> creative_recs: {cre_presence_diff}")
    print(f"Sample 37 presence diff -> comparisons:   {comp_presence_diff}")


if __name__ == "__main__":
    main()

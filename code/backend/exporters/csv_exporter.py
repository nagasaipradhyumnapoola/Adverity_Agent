"""Phase 16: Strict HackerRank Output Contract CSV Exporter & Validator."""
from __future__ import annotations

import csv
import json
from pathlib import Path
from typing import Any

from backend.schemas.models import DecisionPlan

REQUIRED_HEADER = [
    "case_id",
    "allocations_json",
    "unallocated_budget_usd",
    "decision_metrics_json",
    "creative_recommendations_json",
    "comparisons_json",
    "evidence_refs_json",
    "rationale",
]


def _compact_json(obj: list[Any]) -> str:
    return json.dumps(obj, ensure_ascii=False, allow_nan=False, separators=(",", ":"))


def _clean_num(val: float) -> int | float:
    r = round(float(val), 2)
    if abs(r - round(r)) < 1e-6:
        return int(round(r))
    return r


def write_output_csv(plans: list[DecisionPlan], out_path: Path) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open("w", encoding="utf-8", newline="\n") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow(REQUIRED_HEADER)
        for p in plans:
            writer.writerow(
                [
                    p.case_id,
                    _compact_json(p.allocations),
                    _clean_num(p.unallocated_budget_usd),
                    _compact_json(p.decision_metrics),
                    _compact_json(p.creative_recommendations),
                    _compact_json(p.comparisons),
                    _compact_json(p.evidence_refs),
                    p.rationale.replace("\r", " ").replace("\n", " ").strip(),
                ]
            )


def validate_output_csv(csv_path: Path, expected_case_ids: list[str] | None = None) -> dict[str, Any]:
    errors: list[str] = []
    if not csv_path.exists():
        return {"valid": False, "errors": [f"Missing file: {csv_path}"], "row_count": 0}

    raw_bytes = csv_path.read_bytes()
    if b"\r" in raw_bytes or not raw_bytes.endswith(b"\n"):
        errors.append("CSV line endings must use LF.")
    try:
        text = raw_bytes.decode("utf-8")
    except UnicodeDecodeError:
        return {"valid": False, "errors": ["CSV must use UTF-8."], "row_count": 0}
    lines = text.splitlines()
    with csv_path.open("r", encoding="utf-8", newline="") as f:
        reader = csv.reader(f)
        rows = list(reader)

    if not rows:
        return {"valid": False, "errors": ["CSV is empty."], "row_count": 0}

    header = rows[0]
    if header != REQUIRED_HEADER:
        errors.append(f"Header mismatch: {header} != {REQUIRED_HEADER}")

    data_rows = rows[1:]
    seen_ids: list[str] = []
    for idx, row in enumerate(data_rows, start=2):
        if len(row) != len(REQUIRED_HEADER):
            errors.append(f"Row {idx} has {len(row)} columns, expected {len(REQUIRED_HEADER)}")
            continue
        cid = row[0]
        seen_ids.append(cid)
        for jcol in [1, 3, 4, 5, 6]:
            cell = row[jcol]
            if "\n" in cell or "\r" in cell:
                errors.append(f"{cid} col {REQUIRED_HEADER[jcol]} contains newline")
            try:
                parsed = json.loads(cell)
                if not isinstance(parsed, list) or any(not isinstance(item, dict) for item in parsed):
                    errors.append(f"{cid} col {REQUIRED_HEADER[jcol]} must be an array of objects")
                elif cell != _compact_json(parsed):
                    errors.append(f"{cid} col {REQUIRED_HEADER[jcol]} must use compact non-NaN JSON")
            except Exception as exc:
                errors.append(f"{cid} col {REQUIRED_HEADER[jcol]} invalid JSON: {exc}")

    if len(seen_ids) != len(set(seen_ids)):
        errors.append("Duplicate case_id entries found.")

    if expected_case_ids is not None:
        exp_set = set(expected_case_ids)
        got_set = set(seen_ids)
        missing = sorted(exp_set - got_set)
        extra = sorted(got_set - exp_set)
        if missing:
            errors.append(f"Missing {len(missing)} case_ids: {missing[:5]}")
        if extra:
            errors.append(f"Unexpected {len(extra)} case_ids: {extra[:5]}")

    return {
        "valid": len(errors) == 0,
        "row_count": len(data_rows),
        "line_count": len(lines),
        "errors": errors,
    }

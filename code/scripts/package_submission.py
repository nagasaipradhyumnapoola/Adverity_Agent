"""Package only runnable code, dependency declarations, and the matched scored-run evidence."""
from __future__ import annotations

import csv
import hashlib
import json
from pathlib import Path, PurePosixPath
import sys
from tempfile import NamedTemporaryFile
import zipfile

CODE_DIR = Path(__file__).resolve().parents[1]
if str(CODE_DIR) not in sys.path:
    sys.path.insert(0, str(CODE_DIR))

from backend.config import DATASET_DIR, REPO_ROOT, TRACES_DIR
from backend.exporters.csv_exporter import validate_output_csv

MAX_FILE_BYTES = 50_000_000
REQUIRED = {
    "main.py", "README.md", "requirements.txt", ".env.example",
    "backend/api/app.py", "backend/agent/orchestrator.py",
    "evaluation/evaluator.py", "evaluation/evaluation.md", "evaluation/usage_report.md",
    "frontend/package.json", "frontend/package-lock.json", "traces/submission_run.json",
}
SKIP_DIRS = {".git", ".cache", ".pytest_cache", ".venv", "venv", "node_modules", "__pycache__", "dist", "dataset"}


def _digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _release_ids() -> list[str]:
    with (DATASET_DIR / "marketing_requests.csv").open(encoding="utf-8", newline="") as source:
        return [row["case_id"] for row in csv.DictReader(source)]


def _validated_run() -> dict[str, object]:
    manifest_file = TRACES_DIR / "submission_run.json"
    if not manifest_file.exists():
        raise ValueError("Generate a new full scored run through the API before packaging.")
    manifest = json.loads(manifest_file.read_text(encoding="utf-8"))
    run_id = manifest.get("run_id", "")
    if not isinstance(run_id, str) or not run_id.startswith("run_") or not run_id[4:].isalnum():
        raise ValueError("Malformed scored run identifier.")
    ids = _release_ids()
    csv_path = REPO_ROOT / "output.csv"
    validation = validate_output_csv(csv_path, ids)
    if not validation["valid"] or manifest.get("rows") != len(ids):
        raise ValueError("The scored CSV does not cover all release case IDs.")
    for path, key in (
        (csv_path, "output_sha256"),
        (CODE_DIR / "evaluation/evaluation.md", "evaluation_sha256"),
        (CODE_DIR / "evaluation/usage_report.md", "usage_report_sha256"),
    ):
        if _digest(path) != manifest.get(key):
            raise ValueError(f"{path.name} does not match the recorded scored run.")
    plans = json.loads((TRACES_DIR / f"{run_id}_plans.json").read_text(encoding="utf-8"))
    verdicts = json.loads((TRACES_DIR / f"{run_id}_eval.json").read_text(encoding="utf-8"))
    usage = json.loads((TRACES_DIR / f"{run_id}_usage.json").read_text(encoding="utf-8"))
    if (
        [p["case_id"] for p in plans] != ids
        or [v["case_id"] for v in verdicts["cases"]] != ids
        or not all(plan.get("trace") for plan in plans)
        or verdicts["run_id"] != run_id
        or {item["case_id"] for item in usage} != set(ids)
        or any(item["run_id"] != run_id for item in usage)
    ):
        raise ValueError("Scored traces, case verdicts or usage records do not match the full run.")
    return manifest


def _portable_member(name: str) -> bool:
    p = PurePosixPath(name)
    return (
        not p.is_absolute() and ".." not in p.parts and "\\" not in name and ":" not in name
        and not any(part.lower() in SKIP_DIRS for part in p.parts)
        and (not p.name.lower().startswith(".env") or p.name == ".env.example")
        and p.suffix.lower() not in {".pyc", ".pyo", ".zip", ".7z", ".tar", ".gz", ".tsbuildinfo", ".pem", ".key", ".pfx"}
    )


def build_code_zip() -> Path:
    manifest = _validated_run()
    required_names = [
        "main.py", "README.md", "requirements.txt", ".env.example",
        "scripts/package_submission.py", "scripts/win_ocr.ps1", "scripts/run_sample_regression.py",
        "traces/submission_run.json",
        *(f"traces/{manifest['run_id']}_{part}.json" for part in ("plans", "usage", "eval")),
    ]
    files = [CODE_DIR / relative for relative in required_names]
    for dirname in ("backend", "evaluation", "frontend", "prompts", "tests"):
        def add_from(directory: Path) -> None:
            for item in directory.iterdir():
                if item.is_symlink() or not _portable_member(item.relative_to(CODE_DIR).as_posix()):
                    continue
                if item.is_dir():
                    add_from(item)
                elif item.is_file():
                    files.append(item)

        folder = CODE_DIR / dirname
        if folder.is_dir():
            add_from(folder)

    output = REPO_ROOT / "code.zip"
    with NamedTemporaryFile(dir=REPO_ROOT, prefix=".code-", suffix=".tmp", delete=False) as tmp:
        staged = Path(tmp.name)
    try:
        with zipfile.ZipFile(staged, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            for item in sorted(set(files)):
                zf.write(item, item.relative_to(CODE_DIR).as_posix())
        verification = verify_code_zip(staged)
        if not verification["valid"]:
            raise ValueError(f"Staged code archive failed validation: {verification}")
        staged.replace(output)
    finally:
        staged.unlink(missing_ok=True)
    return output


def verify_code_zip(zip_path: Path) -> dict[str, object]:
    with zipfile.ZipFile(zip_path, "r") as zf:
        members = zf.namelist()
        names = set(members)
        bad_crc = zf.testzip()
    missing = sorted(REQUIRED - names)
    forbidden = [name for name in members if not _portable_member(name)]
    size = zip_path.stat().st_size
    duplicate = len({m.casefold() for m in members}) != len(members)
    return {
        "valid": not (missing or forbidden or bad_crc or duplicate or size > MAX_FILE_BYTES),
        "zip_path": str(zip_path), "bytes": size, "size_mb": round(size / 1_000_000, 3), "member_count": len(names),
        "missing_required": missing, "forbidden_members": forbidden, "corrupt_member": bad_crc,
        "duplicate_members": duplicate,
    }


if __name__ == "__main__":
    archive = build_code_zip()
    print(json.dumps(verify_code_zip(archive), indent=2))

"""Phase 20: Clean submission packager for code.zip, output.csv check, and transcript preparation."""
from __future__ import annotations

import shutil
import sys
import zipfile
from pathlib import Path

CODE_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = CODE_DIR.parent
if str(CODE_DIR) not in sys.path:
    sys.path.insert(0, str(CODE_DIR))

from backend.exporters.csv_exporter import validate_output_csv

EXCLUDE_DIRS = {"node_modules", ".venv", "venv", "__pycache__", ".pytest_cache", ".cache", "dist"}
EXCLUDE_FILES = {".env", ".DS_Store", "Thumbs.db"}


def build_code_zip() -> Path:
    stage = REPO_ROOT / "submission-stage" / "code_stage"
    if stage.exists():
        shutil.rmtree(stage)
    stage.mkdir(parents=True, exist_ok=True)

    for item in CODE_DIR.rglob("*"):
        rel = item.relative_to(CODE_DIR)
        if any(part in EXCLUDE_DIRS for part in rel.parts):
            continue
        if item.name in EXCLUDE_FILES or item.suffix in (".pyc", ".pyo"):
            continue
        dest = stage / rel
        if item.is_dir():
            dest.mkdir(parents=True, exist_ok=True)
        else:
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(item, dest)

    out_zip = REPO_ROOT / "code.zip"
    if out_zip.exists():
        out_zip.unlink()

    with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for f in sorted(stage.rglob("*")):
            if f.is_file():
                zf.write(f, f.relative_to(stage).as_posix())

    shutil.rmtree(REPO_ROOT / "submission-stage", ignore_errors=True)
    return out_zip


def verify_code_zip(zip_path: Path) -> dict[str, object]:
    with zipfile.ZipFile(zip_path, "r") as zf:
        bad = zf.testzip()
        names = set(zf.namelist())
    required = [
        "main.py",
        "README.md",
        "requirements.txt",
        ".env.example",
        "evaluation/evaluation.md",
        "evaluation/usage_report.md",
    ]
    missing = [r for r in required if r not in names]
    forbidden = [n for n in names if ".env" == n or "node_modules/" in n or "__pycache__/" in n]
    return {
        "zip_path": str(zip_path),
        "size_mb": round(zip_path.stat().st_size / (1024 * 1024), 3),
        "corrupt_member": bad,
        "member_count": len(names),
        "missing_required": missing,
        "forbidden_members": forbidden,
    }


def main() -> None:
    cz = build_code_zip()
    info = verify_code_zip(cz)
    print("code.zip verification:", info)
    out_csv = REPO_ROOT / "output.csv"
    import csv
    with (REPO_ROOT / "dataset" / "marketing_requests.csv").open("r", encoding="utf-8") as f:
        exp_ids = [r["case_id"] for r in csv.DictReader(f)]
    csv_info = validate_output_csv(out_csv, expected_case_ids=exp_ids)
    print("output.csv verification:", csv_info)


if __name__ == "__main__":
    main()

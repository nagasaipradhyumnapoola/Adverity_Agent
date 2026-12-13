"""Phase 1 deep dataset profiling script for HackerRank Orchestrate Dec 2026."""
from __future__ import annotations

import csv
import json
import sqlite3
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATASET = ROOT / "dataset"
OUT_PATH = ROOT / "code" / "docs" / "dataset_profile.json"


def profile_sqlite(db_path: Path) -> dict:
    conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()
    tables = [
        r[0]
        for r in cur.execute(
            "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
        ).fetchall()
    ]
    result = {"file": db_path.name, "tables": {}}
    for t in tables:
        cols = [dict(r) for r in cur.execute(f"PRAGMA table_info({t})").fetchall()]
        count = cur.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
        sample_rows = [
            dict(r) for r in cur.execute(f"SELECT * FROM {t} LIMIT 5").fetchall()
        ]
        nulls = {}
        distinct_vals = {}
        for c in cols:
            cname = c["name"]
            n_null = cur.execute(
                f"SELECT COUNT(*) FROM {t} WHERE {cname} IS NULL OR {cname} = ''"
            ).fetchone()[0]
            nulls[cname] = n_null
            n_dist = cur.execute(
                f"SELECT COUNT(DISTINCT {cname}) FROM {t}"
            ).fetchone()[0]
            if n_dist <= 30:
                vals = [
                    r[0]
                    for r in cur.execute(
                        f"SELECT DISTINCT {cname} FROM {t} ORDER BY {cname}"
                    ).fetchall()
                ]
                distinct_vals[cname] = vals
            else:
                distinct_vals[cname] = f"<{n_dist} distinct>"
        result["tables"][t] = {
            "row_count": count,
            "columns": cols,
            "null_or_empty": nulls,
            "distinct": distinct_vals,
            "sample_rows": sample_rows,
        }
    conn.close()
    return result


def profile_csv(csv_path: Path) -> dict:
    with csv_path.open("r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        rows = list(reader)
    fields = list(rows[0].keys()) if rows else []
    stats = {
        "file": csv_path.name,
        "row_count": len(rows),
        "columns": fields,
        "distinct_counts": {},
        "value_distributions": {},
    }
    for col in fields:
        vals = [r[col] for r in rows]
        n_dist = len(set(vals))
        stats["distinct_counts"][col] = n_dist
        if n_dist <= 40:
            stats["value_distributions"][col] = dict(Counter(vals))
    return stats


def main() -> None:
    profile = {
        "sqlite": {},
        "csv": {},
        "briefs": [],
        "media": {},
    }
    for db in sorted(DATASET.glob("*.sqlite")):
        profile["sqlite"][db.name] = profile_sqlite(db)

    for c in ["marketing_requests.csv", "sample_marketing_requests.csv", "sample_output.csv"]:
        p = DATASET / c
        if p.exists():
            profile["csv"][c] = profile_csv(p)

    brief_dir = DATASET / "campaign_briefs"
    profile["briefs"] = sorted(p.name for p in brief_dir.glob("*.md"))

    media_dir = DATASET / "media"
    ext_counts = Counter()
    total_bytes = 0
    for p in media_dir.rglob("*"):
        if p.is_file():
            ext_counts[p.suffix.lower()] += 1
            total_bytes += p.stat().st_size
    profile["media"] = {
        "extensions": dict(ext_counts),
        "total_files": sum(ext_counts.values()),
        "total_mb": round(total_bytes / (1024 * 1024), 2),
    }

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(profile, indent=2), encoding="utf-8")
    print(f"Wrote profile to {OUT_PATH}")
    print("SQLite files:", list(profile["sqlite"].keys()))
    for name, info in profile["sqlite"].items():
        for tname, tinfo in info["tables"].items():
            cols = [c["name"] for c in tinfo["columns"]]
            print(f"  {name} -> {tname} ({tinfo['row_count']} rows): {cols}")
    for name, info in profile["csv"].items():
        print(f"CSV {name}: {info['row_count']} rows, cols={info['columns']}")
        for k, v in info["value_distributions"].items():
            print(f"  {k}: {v}")
    print("Briefs:", len(profile["briefs"]))
    print("Media:", profile["media"])


if __name__ == "__main__":
    main()

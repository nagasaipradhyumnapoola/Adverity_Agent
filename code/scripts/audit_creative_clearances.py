"""Audit all creative-clearance cases in the dataset against genuine media/OCR/segment features."""
from __future__ import annotations

import sqlite3
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from backend.config import DATASET_DIR
from backend.evidence.engine import EvidenceStore
from backend.intelligence.creative import CreativeAnalyzer


def main() -> None:
    s = EvidenceStore()
    ca = CreativeAnalyzer()
    conn = sqlite3.connect(f"file:{DATASET_DIR / 'ad_limits.sqlite'}?mode=ro", uri=True)
    conn.row_factory = sqlite3.Row
    sc_conn = sqlite3.connect(f"file:{DATASET_DIR / 'case_scopes.sqlite'}?mode=ro", uri=True)
    sc_case = dict(sc_conn.execute("SELECT scope_id, case_id FROM case_scopes").fetchall())

    checked = set()
    for r in conn.execute("SELECT * FROM ad_limits").fetchall():
        cid = sc_case.get(r["scope_id"])
        if not cid or cid in checked:
            continue
        req, _ = s.get_request(cid)
        lims = s.get_ad_limits([r["scope_id"]], req.as_of)
        act = s.select_active_limit(lims.get((r["scope_id"], r["ad_id"]), []), req.as_of)
        if not act:
            continue
        terms = s.parse_limit_terms(act)
        if not terms.get("is_creative_clearance_rule"):
            continue
        checked.add(cid)
        dels = s.get_deliveries_for_scopes([r["scope_id"]], req.as_of)
        out = []
        for dl in dels:
            ad = s.get_ad(dl.ad_id)
            la = s.select_active_limit(lims.get((dl.scope_id, dl.ad_id), []), req.as_of)
            vs = s.get_video_segments([dl.delivery_id], req.as_of)
            ok, reason = ca.check_creative_clearance(ad=ad, limit=la, video_segments=vs)
            out.append((dl.ad_id, ok, reason))
        print(f"{cid} ({r['scope_id']}): {out}")
    print(f"Total creative-clearance cases checked: {len(checked)}")


if __name__ == "__main__":
    main()

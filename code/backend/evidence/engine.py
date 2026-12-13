"""Phase 4: Temporal Evidence & Data Retrieval Engine (read-only, cutoff-enforced)."""
from __future__ import annotations

import csv
import re
import sqlite3
from contextlib import closing
from pathlib import Path
from typing import Any

from backend.config import DATASET_DIR
from backend.schemas.models import (
    AdLimitRecord,
    AdRecord,
    DeliveryRecord,
    MarketingRequest,
    OutcomeSnapshot,
    ScopeRecord,
    SecondarySnapshot,
    TestSpecRule,
)


def _parse_float(val: str | None) -> float | None:
    if val is None or val == "":
        return None
    return float(val)


class EvidenceStore:
    """Thread-safe read-only loader & temporal query engine over the official dataset."""

    def __init__(self, dataset_dir: Path | None = None) -> None:
        self.dataset_dir = (dataset_dir or DATASET_DIR).resolve()
        self._briefs_by_campaign: dict[str, dict[str, str]] = {}
        self._requests_by_id: dict[str, tuple[MarketingRequest, str]] = {}
        self._ads: dict[str, AdRecord] = {}
        self._load_static()

    def connection(self, db_name: str):
        return closing(self._open_database(db_name))

    def _open_database(self, db_name: str) -> sqlite3.Connection:
        conn = sqlite3.connect((self.dataset_dir / db_name).as_uri() + "?mode=ro", uri=True)
        conn.row_factory = sqlite3.Row
        return conn

    def _load_static(self) -> None:
        # Load campaign briefs
        for bp in sorted((self.dataset_dir / "campaign_briefs").glob("*.md")):
            text = bp.read_text(encoding="utf-8")
            m = re.search(r"Campaign ID\*\*?\s*`?(campaign_\d+)`?", text)
            if m:
                cid = m.group(1)
                title = text.splitlines()[0].lstrip("# ").strip()
                self._briefs_by_campaign[cid] = {
                    "campaign_id": cid,
                    "filename": bp.name,
                    "title": title,
                    "content": text,
                }

        # Load sample and scored CSV requests
        for split, fname in [("sample", "sample_marketing_requests.csv"), ("scored", "marketing_requests.csv")]:
            p = self.dataset_dir / fname
            if not p.exists():
                continue
            with p.open("r", encoding="utf-8") as f:
                for row in csv.DictReader(f):
                    req = MarketingRequest(
                        case_id=row["case_id"],
                        campaign_id=row["campaign_id"],
                        question=row["question"],
                        as_of=row["as_of"],
                        decision_deadline=row["decision_deadline"],
                        budget_usd=float(row["budget_usd"]),
                        objective=row["objective"],
                        success_event=row["success_event"],
                        outcome_value_usd=_parse_float(row.get("outcome_value_usd")),
                        incentive_cost_usd=_parse_float(row.get("incentive_cost_usd")),
                        secondary_metric=row["secondary_metric"],
                        secondary_operator=row["secondary_operator"],
                        secondary_limit_pct=float(row["secondary_limit_pct"]),
                    )
                    self._requests_by_id[req.case_id] = (req, split)

        # Load ads catalog
        conn = self._open_database("ads.sqlite")
        for r in conn.execute("SELECT * FROM ads").fetchall():
            ad = AdRecord(**dict(r))
            self._ads[ad.ad_id] = ad
        conn.close()

    def reload(self) -> dict[str, int]:
        """Re-read official CSV requests, campaign briefs, and ad catalog without losing structure."""
        self._briefs_by_campaign.clear()
        self._requests_by_id.clear()
        self._ads.clear()
        self._load_static()
        return {
            "campaigns": len(self._briefs_by_campaign),
            "requests": len(self._requests_by_id),
            "ads": len(self._ads),
        }

    def import_csv_requests(self, csv_text: str, split: str = "custom") -> list[str]:
        """Parse and load additional marketing requests from user-supplied CSV text in memory."""
        import io

        staged: dict[str, tuple[MarketingRequest, str]] = {}
        reader = csv.DictReader(io.StringIO(csv_text.lstrip("\ufeff")))
        for row in reader:
            cid = (row.get("case_id") or "").strip()
            if not cid:
                continue
            if cid in staged or (cid in self._requests_by_id and self._requests_by_id[cid][1] != "custom"):
                raise ValueError(f"Duplicate or reserved case ID: {cid}")
            req = MarketingRequest(
                case_id=cid,
                campaign_id=row["campaign_id"].strip(),
                question=row["question"].strip(),
                as_of=row["as_of"].strip(),
                decision_deadline=row["decision_deadline"].strip(),
                budget_usd=float(row["budget_usd"]),
                objective=row["objective"].strip(),
                success_event=row["success_event"].strip(),
                outcome_value_usd=_parse_float(row.get("outcome_value_usd")),
                incentive_cost_usd=_parse_float(row.get("incentive_cost_usd")),
                secondary_metric=row["secondary_metric"].strip(),
                secondary_operator=row["secondary_operator"].strip(),
                secondary_limit_pct=float(row["secondary_limit_pct"]),
            )
            staged[req.case_id] = (req, split)
        self._requests_by_id.update(staged)
        return list(staged)

    def get_database_inventory(self) -> list[dict[str, Any]]:
        """Inspect all 8 supplied SQLite databases read-only (tables, rows, size KB)."""
        inventory: list[dict[str, Any]] = []
        for db_path in sorted(self.dataset_dir.glob("*.sqlite")):
            conn = self._open_database(db_path.name)
            tables = [
                r[0]
                for r in conn.execute(
                    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
                ).fetchall()
            ]
            row_count = 0
            for t in tables:
                row_count += int(conn.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0])
            conn.close()
            inventory.append(
                {
                    "database": db_path.name,
                    "tables": tables,
                    "rows": row_count,
                    "size_kb": round(db_path.stat().st_size / 1024, 1),
                }
            )
        return inventory

    def list_requests(self, split: str | None = None) -> list[dict[str, Any]]:
        out = []
        for cid, (req, sp) in self._requests_by_id.items():
            if split and sp != split:
                continue
            out.append({"split": sp, **req.model_dump()})
        return out

    def get_request(self, case_id: str) -> tuple[MarketingRequest, str]:
        if case_id not in self._requests_by_id:
            raise KeyError(f"Unknown case_id: {case_id}")
        return self._requests_by_id[case_id]

    def get_brief(self, campaign_id: str) -> dict[str, str]:
        return self._briefs_by_campaign.get(
            campaign_id,
            {"campaign_id": campaign_id, "filename": "", "title": campaign_id, "content": ""},
        )

    def list_campaigns(self) -> list[dict[str, Any]]:
        counts: dict[str, dict[str, int]] = {}
        for _, (req, sp) in self._requests_by_id.items():
            b = counts.setdefault(req.campaign_id, {"sample": 0, "scored": 0, "custom": 0})
            b[sp] = b.get(sp, 0) + 1
        result = []
        for cid in sorted(self._briefs_by_campaign.keys()):
            brief = self._briefs_by_campaign[cid]
            ads = [a for a in self._ads.values() if a.campaign_id == cid]
            result.append(
                {
                    "campaign_id": cid,
                    "title": brief["title"],
                    "filename": brief["filename"],
                    "sample_cases": counts.get(cid, {}).get("sample", 0),
                    "scored_cases": counts.get(cid, {}).get("scored", 0),
                    "ad_count": len(ads),
                    "peer_ad_count": sum(1 for a in ads if a.ad_source == "peer"),
                }
            )
        return result

    def get_ad(self, ad_id: str) -> AdRecord | None:
        return self._ads.get(ad_id)

    def get_campaign_ads(self, campaign_id: str, include_peer: bool = False) -> list[AdRecord]:
        return [
            a
            for a in self._ads.values()
            if a.campaign_id == campaign_id and (include_peer or a.ad_source == "campaign")
        ]

    def get_case_scopes(self, case_id: str) -> list[ScopeRecord]:
        conn = self._open_database("case_scopes.sqlite")
        rows = [
            ScopeRecord(**dict(r))
            for r in conn.execute("SELECT * FROM case_scopes WHERE case_id = ?", (case_id,)).fetchall()
        ]
        conn.close()
        return rows

    def get_scope(self, scope_id: str) -> ScopeRecord | None:
        conn = self._open_database("case_scopes.sqlite")
        row = conn.execute("SELECT * FROM case_scopes WHERE scope_id = ?", (scope_id,)).fetchone()
        conn.close()
        return ScopeRecord(**dict(row)) if row else None

    def get_deliveries_for_scopes(
        self, scope_ids: list[str], as_of: str
    ) -> list[DeliveryRecord]:
        if not scope_ids:
            return []
        conn = self._open_database("delivery_report.sqlite")
        ph = ",".join("?" * len(scope_ids))
        rows = [
            DeliveryRecord(**dict(r))
            for r in conn.execute(
                f"SELECT * FROM delivery_report WHERE scope_id IN ({ph}) AND delivery_date <= ?",
                (*scope_ids, as_of),
            ).fetchall()
        ]
        conn.close()
        return rows

    def get_delivery(self, delivery_id: str, as_of: str | None = None) -> DeliveryRecord | None:
        conn = self._open_database("delivery_report.sqlite")
        if as_of:
            row = conn.execute(
                "SELECT * FROM delivery_report WHERE delivery_id = ? AND delivery_date <= ?",
                (delivery_id, as_of),
            ).fetchone()
        else:
            row = conn.execute(
                "SELECT * FROM delivery_report WHERE delivery_id = ?",
                (delivery_id,),
            ).fetchone()
        conn.close()
        return DeliveryRecord(**dict(row)) if row else None

    def get_outcome_snapshot(
        self, delivery_id: str, success_event: str, as_of: str
    ) -> OutcomeSnapshot | None:
        """Selects the authoritative outcome snapshot at <= as_of (latest reported_on)."""
        conn = self._open_database("outcome_reports.sqlite")
        rows = [
            dict(r)
            for r in conn.execute(
                """SELECT * FROM outcome_reports
                   WHERE delivery_id = ? AND stage = 'outcome' AND event = ? AND reported_on <= ?
                   ORDER BY reported_on DESC, report_id DESC""",
                (delivery_id, success_event, as_of),
            ).fetchall()
        ]
        conn.close()
        if not rows:
            return None
        top = rows[0]
        status = "confirmed"
        if top["settles_on"] and top["settles_on"] > as_of:
            status = "pending"
            top["count"] = None
        elif top["count"] is None:
            status = "unavailable"
        return OutcomeSnapshot(**top, status=status)

    def get_funnel_snapshots(self, delivery_id: str, as_of: str) -> list[OutcomeSnapshot]:
        conn = self._open_database("outcome_reports.sqlite")
        rows = [
            dict(r)
            for r in conn.execute(
                """SELECT * FROM outcome_reports
                   WHERE delivery_id = ? AND stage = 'funnel' AND reported_on <= ?
                   ORDER BY reported_on DESC""",
                (delivery_id, as_of),
            ).fetchall()
        ]
        conn.close()
        # Keep latest reported_on per event
        seen: set[str] = set()
        out: list[OutcomeSnapshot] = []
        for r in rows:
            if r["event"] in seen:
                continue
            seen.add(r["event"])
            st = "confirmed" if r["count"] is not None else "pending"
            out.append(OutcomeSnapshot(**r, status=st))
        return out

    def get_secondary_snapshot(
        self, delivery_id: str, metric: str, as_of: str
    ) -> SecondarySnapshot | None:
        conn = self._open_database("secondary_reports.sqlite")
        rows = [
            dict(r)
            for r in conn.execute(
                """SELECT * FROM secondary_reports
                   WHERE delivery_id = ? AND metric = ? AND reported_on <= ?
                   ORDER BY reported_on DESC, report_id DESC""",
                (delivery_id, metric, as_of),
            ).fetchall()
        ]
        conn.close()
        if not rows:
            return None
        top = rows[0]
        num = top["numerator"]
        den = top["denominator"]
        if top["settles_on"] and top["settles_on"] > as_of:
            status = "pending"
            top["numerator"] = None
            top["denominator"] = None
            val_pct = None
        elif num is None:
            status = "unavailable"
            val_pct = None
        elif den is None or den == 0:
            status = "unavailable"
            val_pct = None
        else:
            status = "confirmed"
            val_pct = round((num / den) * 100.0, 2)
        return SecondarySnapshot(**top, value_pct=val_pct, status=status)

    def get_ad_limits(
        self, scope_ids: list[str], as_of: str
    ) -> dict[tuple[str, str], list[AdLimitRecord]]:
        """Returns all limit records up to reported_on <= as_of grouped by (scope_id, ad_id)."""
        if not scope_ids:
            return {}
        conn = self._open_database("ad_limits.sqlite")
        ph = ",".join("?" * len(scope_ids))
        rows = [
            dict(r)
            for r in conn.execute(
                f"SELECT * FROM ad_limits WHERE scope_id IN ({ph}) AND reported_on <= ? ORDER BY effective_on ASC, reported_on ASC, limit_id ASC",
                (*scope_ids, as_of),
            ).fetchall()
        ]
        conn.close()
        grouped: dict[tuple[str, str], list[AdLimitRecord]] = {}
        for r in rows:
            rec = AdLimitRecord(
                **r,
                is_visible_at_cutoff=r["reported_on"] <= as_of,
                is_effective_at_cutoff=r["effective_on"] <= as_of,
            )
            grouped.setdefault((rec.scope_id, rec.ad_id), []).append(rec)
        return grouped

    def select_active_limit(
        self, records: list[AdLimitRecord], as_of: str
    ) -> AdLimitRecord | None:
        """Selects the authoritative active limit at as_of, ignoring future-effective or next-cycle unapproved rows."""
        active = []
        for r in records:
            if not (r.is_visible_at_cutoff and r.is_effective_at_cutoff):
                continue
            rl = r.reason.lower()
            if "provisional" in rl or "not approved for the current booking" in rl:
                continue
            if "next-cycle finance revision" in rl:
                continue
            if "next release" in rl or "next allocation window" in rl or "next booking proposal" in rl:
                continue
            active.append(r)
        if not active:
            return None
        active.sort(key=lambda x: (x.effective_on, x.reported_on, x.limit_id))
        return active[-1]

    def parse_limit_terms(self, limit: AdLimitRecord | None) -> dict[str, Any]:
        """Extracts signed finance contribution, indivisible block price, or test slot specs from limit.reason."""
        if not limit:
            return {}
        txt = limit.reason
        tl = txt.lower()
        info: dict[str, Any] = {
            "is_indivisible_block": "signed indivisible booking" in tl or "no partial placement" in tl,
            "signed_contribution_usd": None,
            "is_creative_clearance_rule": any(
                k in tl
                for k in [
                    "cross-check", "sign-off", "signed trafficking handoff", "cleared only if",
                    "caption-only", "must show", "must visibly show", "not the accepted render",
                    "excluded from this placement", "parlour", "cropped", "top 76%",
                    "only cleared render", "requires a visible", "outside this booking",
                    "outside the placement", "is cleared for", "is the only approved",
                    "only if viewers can see", "is insufficient", "cannot substitute",
                ]
            ),
            "test_specs": [],
        }

        # Signed account finance contribution: "Contribution is $9.20 per qualifying order"
        m_contrib = re.search(r"contribution\s+is\s+\$([\d,]+(?:\.\d+)?)\s+per\s+qualifying", tl)
        if m_contrib:
            info["signed_contribution_usd"] = float(m_contrib.group(1).replace(",", ""))

        # Parse test specs in ad_limits.reason (single or two-slot like Standard vs Accelerated)
        if "per arm" in tl or "each arm" in tl or "test slot" in tl:
            info["test_specs"] = self._parse_test_specs(limit)
        return info

    def _parse_test_specs(self, limit: AdLimitRecord) -> list[TestSpecRule]:
        from backend.agent.intent import parse_date_mention

        txt = limit.reason
        ref_year = int(limit.effective_on[:4])
        start_date = None
        for m in re.finditer(r"(?:slot\s+is|begins|start)\s+([A-Za-z]+\s+\d{1,2}|20\d{2}-\d{2}-\d{2})", txt, re.IGNORECASE):
            d = parse_date_mention(m.group(1), ref_year)
            if d:
                start_date = d
                break

        m_rev = re.search(r"allow\s+(?:(two|three|one|four|five|\d+)\s+(?:more\s+)?days)", txt, re.IGNORECASE)
        word_nums = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5}
        review_days = None
        if m_rev:
            raw_n = m_rev.group(1).lower()
            review_days = word_nums.get(raw_n) or int(raw_n)

        specs: list[TestSpecRule] = []
        # Check for Standard vs Accelerated dual slots
        dual = re.findall(
            r"(Standard|Accelerated)\s+costs\s+\$([\d.]+)\s+total,\s+needs\s+(\d+)[^.]*?,\s+(?:has|can deliver)\s+(\d+)[^.]*?,\s+and\s+(?:delivers|has)\s+(\d+)[^.]*\.",
            txt,
            re.IGNORECASE,
        )
        if dual:
            # More robust split per sentence starting with Standard / Accelerated
            for slot_name in ["Standard", "Accelerated"]:
                sm = re.search(rf"({slot_name}\s+costs\s+[^.]+\.)", txt, re.IGNORECASE)
                if sm:
                    s = sm.group(1)
                    cost_m = re.search(r"costs\s+\$([\d.]+)\s+total", s, re.I)
                    need_m = re.search(r"needs\s+(\d+)", s, re.I)
                    avail_m = re.search(r"(\d+)\s+(?:available|approved\s+unique\s+users)\s+per\s+arm", s, re.I)
                    rate_m = re.search(r"(?:delivers|deliver)\s+(\d+)\s+per\s+arm\s+per\s+day", s, re.I)
                    specs.append(
                        TestSpecRule(
                            slot_name=slot_name,
                            total_cost_usd=float(cost_m.group(1)) if cost_m else None,
                            min_recipients_per_arm=int(need_m.group(1)) if need_m else None,
                            available_per_arm=int(avail_m.group(1)) if avail_m else None,
                            daily_capacity_per_arm=int(rate_m.group(1)) if rate_m else None,
                            start_date=start_date,
                            review_days=review_days,
                            source_id=limit.limit_id,
                            source_text=s,
                        )
                    )
            return specs

        # Single slot format
        m_media = re.search(r"(?:media(?:\s+floor)?\s+is|media\s+is)\s+\$([\d.]+)\s+(?:for\s+each|per)\s+arm", txt, re.I)
        m_setup = re.search(r"setup\s+(?:is|charge)\s+\$([\d.]+)", txt, re.I)
        m_need = re.search(r"(?:book|takes)\s+(\d+)\s+(?:distinct|unique)\s+eligible", txt, re.I)
        m_avail = re.search(r"(\d+)\s+available\s+per\s+arm", txt, re.I)
        m_rate = re.search(
            r"(?:(?:assign|assigned|delivers|deliver)\s+(\d+)|(\d+)\s+(?:assigned|delivered))\s+per\s+arm\s+(?:per|each)\s+day",
            txt,
            re.I,
        )
        daily_rate = int(m_rate.group(1) or m_rate.group(2)) if m_rate else None
        media_arm = float(m_media.group(1)) if m_media else None
        setup = float(m_setup.group(1)) if m_setup else 0.0
        total_cost = (2 * media_arm + setup) if media_arm is not None else None
        specs.append(
            TestSpecRule(
                slot_name="Signed Slot",
                media_per_arm_usd=media_arm,
                setup_fee_usd=setup,
                total_cost_usd=total_cost,
                min_recipients_per_arm=int(m_need.group(1)) if m_need else None,
                available_per_arm=int(m_avail.group(1)) if m_avail else None,
                daily_capacity_per_arm=daily_rate,
                start_date=start_date,
                review_days=review_days,
                source_id=limit.limit_id,
                source_text=txt,
            )
        )
        return specs

    def get_ab_tests_for_deliveries(self, delivery_ids: list[str], as_of: str) -> list[dict[str, Any]]:
        if not delivery_ids:
            return []
        conn = self._open_database("ab_tests.sqlite")
        ph = ",".join("?" * len(delivery_ids))
        comp_ids = [
            r[0]
            for r in conn.execute(
                f"SELECT DISTINCT comparison_id FROM ab_tests WHERE delivery_id IN ({ph}) AND reported_on <= ?",
                (*delivery_ids, as_of),
            ).fetchall()
        ]
        if not comp_ids:
            conn.close()
            return []
        cph = ",".join("?" * len(comp_ids))
        rows = [
            dict(r)
            for r in conn.execute(
                f"SELECT * FROM ab_tests WHERE comparison_id IN ({cph}) AND reported_on <= ? ORDER BY comparison_id, arm_id, delivery_id",
                (*comp_ids, as_of),
            ).fetchall()
        ]
        conn.close()
        return rows

    def get_video_segments(self, delivery_ids: list[str], as_of: str) -> list[dict[str, Any]]:
        if not delivery_ids:
            return []
        conn = self._open_database("video_segment_metrics.sqlite")
        ph = ",".join("?" * len(delivery_ids))
        rows = [
            dict(r)
            for r in conn.execute(
                f"SELECT * FROM video_segment_metrics WHERE delivery_id IN ({ph}) AND reported_on <= ? ORDER BY delivery_id, segment_start_ms",
                (*delivery_ids, as_of),
            ).fetchall()
        ]
        conn.close()
        return rows

    def get_peer_deliveries_for_campaign(self, campaign_id: str, as_of: str) -> list[dict[str, Any]]:
        peer_ads = [a for a in self._ads.values() if a.campaign_id == campaign_id and a.ad_source == "peer"]
        if not peer_ads:
            return []
        conn = self._open_database("delivery_report.sqlite")
        ph = ",".join("?" * len(peer_ads))
        rows = [
            dict(r)
            for r in conn.execute(
                f"SELECT * FROM delivery_report WHERE ad_id IN ({ph}) AND delivery_date <= ?",
                (*[a.ad_id for a in peer_ads], as_of),
            ).fetchall()
        ]
        conn.close()
        return rows

    def get_record_by_id(self, source_id: str) -> dict[str, Any] | None:
        """Evidence lookup tool by source_id for the Evidence Centre & API."""
        if source_id.startswith("campaign_"):
            brief = self.get_brief(source_id)
            return {"source_type": "campaign_brief", "record": brief} if brief else None
        if source_id.startswith("case_"):
            try:
                req, sp = self.get_request(source_id)
                return {"source_type": "request", "split": sp, "record": req.model_dump()}
            except KeyError:
                return None
        if source_id.startswith("ad-limit_"):
            conn = self._open_database("ad_limits.sqlite")
            r = conn.execute("SELECT * FROM ad_limits WHERE limit_id = ?", (source_id,)).fetchone()
            conn.close()
            return {"source_type": "ad_limit", "record": dict(r)} if r else None
        if source_id.startswith("ad_"):
            ad = self.get_ad(source_id)
            return {"source_type": "ad", "record": ad.model_dump()} if ad else None
        if source_id.startswith("scope_"):
            sc = self.get_scope(source_id)
            return {"source_type": "scope", "record": sc.model_dump()} if sc else None
        if source_id.startswith("delivery_"):
            dl = self.get_delivery(source_id)
            return {"source_type": "delivery", "record": dl.model_dump()} if dl else None
        if source_id.startswith("outcome-report_"):
            conn = self._open_database("outcome_reports.sqlite")
            r = conn.execute("SELECT * FROM outcome_reports WHERE report_id = ?", (source_id,)).fetchone()
            conn.close()
            return {"source_type": "outcome_report", "record": dict(r)} if r else None
        if source_id.startswith("secondary-report_"):
            conn = self._open_database("secondary_reports.sqlite")
            r = conn.execute("SELECT * FROM secondary_reports WHERE report_id = ?", (source_id,)).fetchone()
            conn.close()
            return {"source_type": "secondary_report", "record": dict(r)} if r else None
        if source_id.startswith("ab-test_"):
            conn = self._open_database("ab_tests.sqlite")
            rows = [dict(r) for r in conn.execute("SELECT * FROM ab_tests WHERE comparison_id = ?", (source_id,)).fetchall()]
            conn.close()
            return {"source_type": "ab_test", "record": rows} if rows else None
        if source_id.startswith("video-segment_"):
            conn = self._open_database("video_segment_metrics.sqlite")
            r = conn.execute("SELECT * FROM video_segment_metrics WHERE segment_report_id = ?", (source_id,)).fetchone()
            conn.close()
            return {"source_type": "video_segment", "record": dict(r)} if r else None
        return None

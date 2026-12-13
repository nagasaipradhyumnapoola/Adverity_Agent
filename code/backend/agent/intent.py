"""Phase 3: Typed Business Intent Compiler."""
from __future__ import annotations

import re
from datetime import datetime
from typing import Any

from backend.schemas.models import BusinessIntent, MarketingRequest, SharedCapRule

MONTH_MAP = {
    "january": 1, "jan": 1,
    "february": 2, "feb": 2,
    "march": 3, "mar": 3,
    "april": 4, "apr": 4,
    "may": 5,
    "june": 6, "jun": 6,
    "july": 7, "jul": 7,
    "august": 8, "aug": 8,
    "september": 9, "sep": 9, "sept": 9,
    "october": 10, "oct": 10,
    "november": 11, "nov": 11,
    "december": 12, "dec": 12,
}


def parse_date_mention(text: str, ref_year: int) -> str | None:
    """Parses either ISO YYYY-MM-DD or Month Day mentions into YYYY-MM-DD."""
    iso = re.search(r"\b(20\d{2}-\d{2}-\d{2})\b", text)
    if iso:
        return iso.group(1)
    m = re.search(
        r"\b(January|Jan|February|Feb|March|Mar|April|Apr|May|June|Jun|July|Jul|August|Aug|September|Sept|Sep|October|Oct|November|Nov|December|Dec)\.?\s+(\d{1,2})(?:,\s*(20\d{2}))?\b",
        text,
        re.IGNORECASE,
    )
    if m:
        mon = MONTH_MAP[m.group(1).lower()]
        day = int(m.group(2))
        yr = int(m.group(3)) if m.group(3) else ref_year
        try:
            return datetime(yr, mon, day).strftime("%Y-%m-%d")
        except ValueError:
            return None
    return None


def extract_shared_caps(question: str, as_of: str) -> list[SharedCapRule]:
    """Extracts natural-language shared spend caps effective on or before as_of."""
    rules: list[SharedCapRule] = []
    # Pattern: "The shared cap covers ad_135 and ad_136 together. The shared cap published and effective on 2026-09-29 was $133. ..."
    ad_group_match = re.search(
        r"shared\s+(?:spend\s+)?cap\s+covers\s+((?:ad_\d+(?:\s*(?:,|and)\s*)?)+)",
        question,
        re.IGNORECASE,
    )
    if not ad_group_match:
        # Also match "ad_X and ad_Y share a ... cap"
        ad_group_match = re.search(
            r"((?:ad_\d+(?:\s*(?:,|and)\s*)?)+)\s+share\s+a",
            question,
            re.IGNORECASE,
        )
    if not ad_group_match:
        return rules

    ad_ids = re.findall(r"ad_\d+", ad_group_match.group(1))
    if not ad_ids:
        return rules

    # Find dated cap statements
    dated_caps: list[tuple[str, str, float, str]] = []
    for sent in re.split(r"(?<=[.!?])\s+", question):
        if "cap" not in sent.lower():
            continue
        amt_m = re.search(r"\$([\d,]+(?:\.\d+)?)", sent)
        if not amt_m:
            continue
        amt = float(amt_m.group(1).replace(",", ""))
        dates = re.findall(r"20\d{2}-\d{2}-\d{2}", sent)
        eff_date = dates[-1] if dates else as_of
        rep_date = dates[0] if dates else as_of
        if rep_date <= as_of and eff_date <= as_of:
            dated_caps.append((eff_date, rep_date, amt, sent.strip()))

    if dated_caps:
        dated_caps.sort(key=lambda x: (x[0], x[1]))
        eff_d, rep_d, amt, src = dated_caps[-1]
        rules.append(
            SharedCapRule(
                ad_ids=ad_ids,
                cap_usd=amt,
                effective_on=eff_d,
                reported_on=rep_d,
                source_text=src,
            )
        )
    return rules


def compile_intent(req: MarketingRequest, brief_text: str = "") -> BusinessIntent:
    """Compiles a raw MarketingRequest and brief into a typed BusinessIntent."""
    q = req.question
    ql = q.lower()
    as_of_year = int(req.as_of[:4])

    clauses: list[dict[str, str]] = [
        {"field": "objective", "value": req.objective, "source": f"CSV column objective={req.objective}"},
        {
            "field": "secondary_guardrail",
            "value": f"{req.secondary_metric} {req.secondary_operator} {req.secondary_limit_pct}%",
            "source": "CSV secondary_metric/operator/limit_pct",
        },
        {"field": "budget_usd", "value": str(req.budget_usd), "source": f"CSV budget_usd={req.budget_usd}"},
        {"field": "cutoff", "value": req.as_of, "source": f"CSV as_of={req.as_of}"},
    ]

    is_discrete_block = any(
        p in ql
        for p in [
            "complete block",
            "no partial blocks",
            "no partial placement",
            "signed indivisible",
            "indivisible booking",
            "one more $",
            "block for",
            "media block",
        ]
    )
    is_full_budget_alt = "reservations are full-budget alternatives" in ql or (
        "full placement" in ql and "use at most one" in ql
    )
    max_one_block = is_full_budget_alt or "at most one" in ql or "which signed booking" in ql or "which placement" in ql and is_discrete_block

    shared_caps = extract_shared_caps(q, req.as_of)
    for sc in shared_caps:
        clauses.append({"field": "shared_cap", "value": f"{sc.ad_ids} <= ${sc.cap_usd}", "source": sc.source_text})

    # Detect test deadline in question
    test_deadline = None
    for sent in re.split(r"(?<=[.!?])\s+", q):
        sl = sent.lower()
        if any(k in sl for k in ["result deadline", "deadline", "by ", "before ", "in time", "cannot be met", "result date", "meet the", "review is on", "readout"]):
            if any(k in sl for k in ["test", "result", "experiment", "comparison", "slot", "settle", "review is on", "readout"]):
                d = parse_date_mention(sent, as_of_year)
                if d:
                    test_deadline = d

    # Detect explicit test budget per arm
    test_budget_per_arm = None
    m_arm = re.search(r"\$([\d,]+(?:\.\d+)?)\s*(?:of\s+media\s+)?(?:for\s+each\s+arm|per\s+arm|-per-arm)", ql)
    if m_arm:
        test_budget_per_arm = float(m_arm.group(1).replace(",", ""))

    m_setup = re.search(r"setup\s+(?:fee|charge)\s+(?:of\s+)?\$([\d,]+(?:\.\d+)?)", ql)
    test_setup_fee = float(m_setup.group(1).replace(",", "")) if m_setup else None

    # Detect draft test question inside quotes
    test_q_match = re.search(r"[‘'\"]([^’'\"]+\?)[’'\"]", q)
    test_question_text = test_q_match.group(1) if test_q_match else None

    explicit_deliveries = sorted(set(re.findall(r"delivery_\d+", q)))

    # Word-boundary precision for creative recommendations vs incidental mention of "creative" or "still"
    has_creative_action = bool(
        re.search(
            r"\b(propose|recommend|suggest|draft|sketch|write|rewrite|edit|refresh|borrow|adapt|create|make|carry over|test)\b",
            ql,
        )
    )
    has_creative_noun = bool(
        re.search(
            r"\b(opening-shot|opening\s+edit|opening\s+shot|timestamp|video\s+segment|segment\s+engagement|video\s+cut|new\s+creative|creative\s+brief|creative\s+edit|creative\s+test|second\s+sentence|copy\s+experiment|verification-message|delivery-message|framing|image\s+detail|visual\s+element|still\s+to\s+use|cta\s+clicks)\b",
            ql,
        )
    )
    needs_creative_rec = (
        has_creative_noun
        or (has_creative_action and bool(re.search(r"\b(creative|copy|sentence|wording|headline|caption|opening|video|visual|image|angle|idea)\b", ql)))
        or "suggest one idea" in ql
    )
    needs_new_creative_brief = any(k in ql for k in ["new creative", "creative brief", "make a new", "fresh creative", "refresh"])
    needs_video_segment = bool(
        re.search(r"\b(timestamp|segment|playbacks|cta\s+clicks|opening-shot|opening\s+edit|opening\s+shot|played\s+portion|video\s+slot)\b", ql)
    )
    needs_completed_ab = bool(
        re.search(r"\b(completed\s+(?:a/b|comparison|test|trial)|finished\s+test|trial\s+establish|completed\s+trial)\b", ql)
    )

    # Distinguish A/B experiment proposals from stress-tests / test-drives / test-mode / starter tests
    ql_cleaned = re.sub(r"\b(stress-test|stress\s+test|test\s+drive|test-mode|starter\s+tests|test\s+whether\s+a\s+second)\b", "", ql)
    needs_proposed_ab = bool(
        re.search(
            r"\b(propose|follow-up|follow\s+up|a/b|experiment|rerun|different assignment|testable|future\s+test|would\s+you\s+test|opening-shot\s+test|copy\s+test|delivery-message\s+test|model-check\s+opening\s+test|price\s+the\s+test|draft\s+.*?\btest\b|sketch\s+.*?\btest\b|test\s+next|test\s+later|test\s+the\s+(?:second|pickup|opening|delivery|framing|sentence))\b",
            ql_cleaned,
        )
    )
    needs_peer = any(
        k in ql
        for k in ["peer", "competitor", "similar company", "benchmark", "meesho", "new balance", "anker"]
    )
    needs_stress = any(
        k in ql
        for k in ["stress-test", "stress test", "one additional", "second substitution", "reversed", "one fewer", "if one of the", "largest number of"]
    )
    needs_headroom = any(k in ql for k in ["cushion", "headroom", "percentage-point", "percentage point", "another dollar", "still have room", "reopen", "absorb"])
    needs_forecast = any(k in ql for k in ["project", "forecast", "expected"])

    # Detect per-ad signed contribution terms in question (e.g., "$22 per qualifying unit for ad_09 and $25 for ad_11")
    ad_contributions_usd: dict[str, float] = {}
    for sent in re.split(r"(?<=[.!?])\s+", q):
        sl = sent.lower()
        if "contribution" in sl and ("ad_" in sl):
            # Check if dated and <= as_of
            dates = re.findall(r"20\d{2}-\d{2}-\d{2}", sent)
            if dates and any(d > req.as_of for d in dates):
                continue
            if "not approved" in sl:
                continue
            for m_c in re.finditer(r"\$([\d,]+(?:\.\d+)?)\s*(?:per\s+qualifying\s+\w+\s+)?(?:for\s+)?(ad_\d+)", sent, re.IGNORECASE):
                ad_contributions_usd[m_c.group(2)] = float(m_c.group(1).replace(",", ""))
            for m_c in re.finditer(r"(ad_\d+)\s*(?:is|at|:)?\s*\$([\d,]+(?:\.\d+)?)", sent, re.IGNORECASE):
                ad_contributions_usd.setdefault(m_c.group(1), float(m_c.group(2).replace(",", "")))

    return BusinessIntent(
        case_id=req.case_id,
        campaign_id=req.campaign_id,
        as_of=req.as_of,
        decision_deadline=req.decision_deadline,
        budget_usd=req.budget_usd,
        objective=req.objective,
        success_event=req.success_event,
        outcome_value_usd=req.outcome_value_usd,
        incentive_cost_usd=req.incentive_cost_usd or 0.0,
        secondary_metric=req.secondary_metric,
        secondary_operator=req.secondary_operator,
        secondary_limit_pct=req.secondary_limit_pct,
        is_discrete_block=is_discrete_block,
        is_full_budget_alternative=is_full_budget_alt,
        max_one_block=max_one_block,
        rounding_mode="floor",
        shared_caps=shared_caps,
        needs_creative_rec=needs_creative_rec,
        needs_new_creative_brief=needs_new_creative_brief,
        needs_video_segment_analysis=needs_video_segment,
        needs_completed_ab=needs_completed_ab,
        needs_proposed_ab=needs_proposed_ab,
        needs_peer_analysis=needs_peer,
        needs_stress_test=needs_stress,
        needs_headroom=needs_headroom,
        needs_forecast=needs_forecast,
        explicit_delivery_refs=explicit_deliveries,
        test_deadline=test_deadline,
        test_budget_per_arm_usd=test_budget_per_arm,
        test_setup_fee_usd=test_setup_fee,
        test_question_text=test_question_text,
        ad_contributions_usd=ad_contributions_usd,
        extracted_clauses=clauses,
    )

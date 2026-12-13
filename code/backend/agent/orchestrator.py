"""Phase 2 & 10: Adverity Agent Orchestrator with Tool-Calling Trace & Targeted Repair Loop."""
from __future__ import annotations

import time
from typing import Any

from backend.config import PROMPTS_DIR, Settings, get_settings
from backend.evidence.engine import EvidenceStore
from backend.intelligence.creative import CreativeAnalyzer
from backend.intelligence.experiments import (
    analyze_completed_ab_tests,
    build_proposed_experiment,
    is_delivery_refill_contaminated,
)
from backend.intelligence.finance import (
    aggregate_deliveries,
    check_secondary_limit,
    compute_cohort_headroom,
    compute_cost_per_outcome,
    compute_net_value,
    project_block_outcomes,
)
from backend.intelligence.funnel import diagnose_candidate_funnel
from backend.optimization.solver import solve_allocation
from backend.providers.llm import ModelProvider
from backend.providers.usage import UsageTracker
from backend.schemas.models import (
    BusinessIntent,
    CandidateEvaluation,
    DecisionPlan,
    MetricDetail,
    SecondaryMetricDetail,
    TestSpecRule,
    TraceStep,
)
from backend.agent.intent import compile_intent
from backend.verification.evaluator import IndependentEvaluator


class AgentOrchestrator:
    """Single unified decision engine powering Web UI, FastAPI REST/SSE, and CLI batch runner."""

    def __init__(
        self,
        store: EvidenceStore | None = None,
        creative: CreativeAnalyzer | None = None,
        settings: Settings | None = None,
        usage: UsageTracker | None = None,
    ) -> None:
        self.settings = settings or get_settings()
        self.usage = usage or UsageTracker()
        self.store = store or EvidenceStore()
        self.creative = creative or CreativeAnalyzer()
        self.provider = ModelProvider(settings=self.settings, usage=self.usage)
        self.evaluator = IndependentEvaluator(store=self.store, creative=self.creative)

    def _trace(
        self,
        steps: list[TraceStep],
        *,
        node_id: str,
        tool_name: str,
        phase: str,
        t0: float,
        summary: str,
        status: str = "ok",
        inputs: dict[str, Any] | None = None,
        outputs: dict[str, Any] | None = None,
    ) -> None:
        steps.append(
            TraceStep(
                step_id=f"step_{len(steps) + 1:02d}",
                node_id=node_id,
                tool_name=tool_name,
                phase=phase,
                status=status,  # type: ignore[arg-type]
                duration_ms=round((time.perf_counter() - t0) * 1000.0, 2),
                summary=summary,
                inputs=inputs or {},
                outputs=outputs or {},
            )
        )

    def solve_case(
        self,
        case_id: str,
        *,
        run_id: str = "interactive",
        override_as_of: str | None = None,
        override_budget_usd: float | None = None,
    ) -> DecisionPlan:
        started = time.perf_counter()
        trace: list[TraceStep] = []

        # Step 1: Load Request & Brief
        t0 = time.perf_counter()
        req, split = self.store.get_request(case_id)
        if override_as_of:
            req = req.model_copy(update={"as_of": override_as_of})
        if override_budget_usd is not None:
            req = req.model_copy(update={"budget_usd": override_budget_usd})
        brief = self.store.get_brief(req.campaign_id)
        self._trace(
            trace,
            node_id="intent_compiler",
            tool_name="load_request_and_brief",
            phase="Phase 3/4",
            t0=t0,
            summary=f"Loaded {case_id} ({split}, {req.campaign_id}, as_of={req.as_of}, budget=${req.budget_usd}).",
            inputs={"case_id": case_id, "as_of": req.as_of},
            outputs={"campaign_id": req.campaign_id, "objective": req.objective, "brief": brief.get("filename")},
        )

        # Step 2: Compile Business Intent
        t0 = time.perf_counter()
        intent = compile_intent(req, brief.get("content", ""))
        self._trace(
            trace,
            node_id="intent_compiler",
            tool_name="compile_business_intent",
            phase="Phase 3",
            t0=t0,
            summary=f"Compiled intent: obj={intent.objective}, guardrail={intent.secondary_metric} {intent.secondary_operator} {intent.secondary_limit_pct}%, discrete={intent.is_discrete_block}.",
            inputs={"question_len": len(req.question)},
            outputs={"shared_caps": len(intent.shared_caps), "flags": {"creative": intent.needs_creative_rec, "ab": intent.needs_proposed_ab, "peer": intent.needs_peer_analysis}},
        )

        # Step 3: Retrieve Scopes & Deliveries (strict cutoff)
        t0 = time.perf_counter()
        scopes = self.store.get_case_scopes(case_id)
        scope_map = {s.scope_id: s for s in scopes}
        scope_ids = [s.scope_id for s in scopes]
        deliveries = self.store.get_deliveries_for_scopes(scope_ids, intent.as_of)
        deliveries_by_id = {d.delivery_id: d for d in deliveries}
        self._trace(
            trace,
            node_id="temporal_evidence",
            tool_name="retrieve_scopes_and_deliveries",
            phase="Phase 4",
            t0=t0,
            summary=f"Retrieved {len(scopes)} scopes ({sum(1 for s in scopes if s.eligible == 1)} eligible) and {len(deliveries)} deliveries <= {intent.as_of}.",
            inputs={"case_id": case_id, "as_of": intent.as_of},
            outputs={"scope_ids": scope_ids, "delivery_count": len(deliveries)},
        )

        # Step 4: Retrieve Outcome Reports, Secondary Reports, and Ad Limits
        t0 = time.perf_counter()
        limits_map = self.store.get_ad_limits(scope_ids, intent.as_of)
        all_del_ids = [d.delivery_id for d in deliveries]
        video_segs = self.store.get_video_segments(all_del_ids, intent.as_of)
        vsegs_by_del: dict[str, list[dict[str, Any]]] = {}
        for vs in video_segs:
            vsegs_by_del.setdefault(vs["delivery_id"], []).append(vs)

        campaign_ads = self.store.get_campaign_ads(intent.campaign_id, include_peer=True)
        ads_by_id = {a.ad_id: a for a in campaign_ads}
        self._trace(
            trace,
            node_id="temporal_evidence",
            tool_name="retrieve_reports_and_limits",
            phase="Phase 4",
            t0=t0,
            summary=f"Loaded ad_limits for {len(limits_map)} pairs, {len(video_segs)} video segments, {len(campaign_ads)} campaign/peer ads.",
            outputs={"limit_pairs": len(limits_map), "video_segments": len(video_segs)},
        )

        # Step 5 & 6 & 7: Creative Clearance + Funnel Root-Cause + Financial Intelligence
        t0 = time.perf_counter()
        candidates: list[CandidateEvaluation] = []
        funnel_diagnoses = []
        decision_metrics: list[dict[str, Any]] = []
        evidence_refs: list[dict[str, str]] = [
            {
                "source_id": case_id,
                "detail": f"{intent.objective} for {intent.success_event}; budget ${intent.budget_usd:g}, cutoff {intent.as_of}, {intent.secondary_metric} {intent.secondary_operator} {intent.secondary_limit_pct:g}%.",
            }
        ]
        seen_ref_ids: set[str] = {case_id}

        def add_ref(sid: str, detail: str) -> None:
            if sid not in seen_ref_ids:
                seen_ref_ids.add(sid)
                evidence_refs.append({"source_id": sid, "detail": detail})

        if brief:
            add_ref(intent.campaign_id, f"Client brief {brief['filename']} defines the campaign audience and qualifying outcome.")

        for s in scopes:
            cap_txt = f"${s.max_spend_usd:g}" if s.max_spend_usd is not None else "uncapped"
            add_ref(
                s.scope_id,
                f"{'Eligible' if s.eligible == 1 else 'Ineligible'} placement in {s.region or s.country or s.scope_id}. Spend cap {cap_txt}.",
            )

        collected_test_specs: list[TestSpecRule] = []
        stress_tests: list[dict[str, Any]] = []
        sec_counts_map: dict[tuple[str, str], tuple[int, int]] = {}

        ab_rows = self.store.get_ab_tests_for_deliveries(all_del_ids, intent.as_of)
        ab_by_del: dict[str, list[dict[str, Any]]] = {}
        for abr in ab_rows:
            ab_by_del.setdefault(abr["delivery_id"], []).append(abr)

        # Group deliveries by (scope_id, ad_id) so multi-delivery arms are pooled cleanly or refills excluded
        grouped_dels: dict[tuple[str, str], list[Any]] = {}
        for dl in deliveries:
            grouped_dels.setdefault((dl.scope_id, dl.ad_id), []).append(dl)

        for (sid_key, ad_key), dlist in grouped_dels.items():
            # Filter out contaminated refill deliveries when multi-delivery arm exists
            clean_dlist = []
            for d_item in dlist:
                contam, _ = is_delivery_refill_contaminated(ab_by_del.get(d_item.delivery_id, []))
                if contam:
                    add_ref(d_item.delivery_id, f"{d_item.delivery_id} is a contaminated refill and was excluded from the decision.")
                else:
                    clean_dlist.append(d_item)
            if not clean_dlist:
                continue

            dl = clean_dlist[0]
            sc = scope_map[sid_key]
            ad = ads_by_id.get(ad_key)
            lim_records = limits_map.get((sid_key, ad_key), [])
            active_lim = self.store.select_active_limit(lim_records, intent.as_of)
            lim_terms = self.store.parse_limit_terms(active_lim)
            if lim_terms.get("test_specs"):
                collected_test_specs.extend(lim_terms["test_specs"])

            vsegs = [vs for d_item in clean_dlist for vs in vsegs_by_del.get(d_item.delivery_id, [])]
            creative_ok, creative_reason = self.creative.check_creative_clearance(
                ad=ad, limit=active_lim, video_segments=vsegs
            )

            eff_ad_cap = active_lim.max_spend_usd if active_lim else None
            if active_lim:
                add_ref(active_lim.limit_id, f"Active limit for {dl.ad_id}/{dl.scope_id}: max_spend=${active_lim.max_spend_usd} ({active_lim.reason[:100]}).")

            # Aggregate snapshots across clean_dlist
            if len(clean_dlist) == 1:
                out_snap = self.store.get_outcome_snapshot(dl.delivery_id, intent.success_event, intent.as_of)
                funnel_snaps = self.store.get_funnel_snapshots(dl.delivery_id, intent.as_of)
                sec_snap = self.store.get_secondary_snapshot(dl.delivery_id, intent.secondary_metric, intent.as_of)
                total_spend = dl.spend_usd
                total_imp = dl.impressions or 0
                total_clicks = dl.clicks or 0
                qual_out = out_snap.count if out_snap and out_snap.status == "confirmed" else None
                out_status = out_snap.status if out_snap else "unavailable"
                sec_val = sec_snap.value_pct if sec_snap else None
                sec_status = sec_snap.status if sec_snap else "unavailable"
                sec_num = sec_snap.numerator if sec_snap else None
                sec_den = sec_snap.denominator if sec_snap else None
                if out_snap:
                    add_ref(out_snap.report_id, f"{sc.region or sc.scope_id} qualifying outcome report for {dl.ad_id}: {qual_out} ({out_status}).")
                if sec_snap:
                    if sec_status == "pending":
                        add_ref(sec_snap.report_id, f"{intent.secondary_metric} is pending. Expected {sec_snap.settles_on}.")
                    else:
                        add_ref(sec_snap.report_id, f"{intent.secondary_metric} was {sec_num} of {sec_den} over {sec_snap.window_days} days.")
            else:
                agg_items = []
                funnel_snaps = self.store.get_funnel_snapshots(dl.delivery_id, intent.as_of)
                out_snap = None
                sec_snap = None
                for d_item in clean_dlist:
                    o_i = self.store.get_outcome_snapshot(d_item.delivery_id, intent.success_event, intent.as_of)
                    s_i = self.store.get_secondary_snapshot(d_item.delivery_id, intent.secondary_metric, intent.as_of)
                    if o_i:
                        out_snap = o_i
                        add_ref(o_i.report_id, f"{sc.region or sc.scope_id} outcome report ({d_item.delivery_id}) for {d_item.ad_id}: {o_i.count} ({o_i.status}).")
                    if s_i:
                        sec_snap = s_i
                        add_ref(s_i.report_id, f"{intent.secondary_metric} ({d_item.delivery_id}) was {s_i.numerator}/{s_i.denominator} ({s_i.status}).")
                    agg_items.append(
                        {
                            "spend_usd": d_item.spend_usd,
                            "impressions": d_item.impressions or 0,
                            "clicks": d_item.clicks or 0,
                            "qualifying_outcomes": o_i.count if o_i and o_i.status == "confirmed" else None,
                            "sec_numerator": s_i.numerator if s_i and s_i.status == "confirmed" else None,
                            "sec_denominator": s_i.denominator if s_i and s_i.status == "confirmed" else None,
                        }
                    )
                agg = aggregate_deliveries(agg_items)
                total_spend = agg["spend_usd"]
                total_imp = agg["impressions"]
                total_clicks = agg["clicks"]
                qual_out = agg["qualifying_outcomes"]
                out_status = "confirmed" if qual_out is not None else (out_snap.status if out_snap else "unavailable")
                sec_num = agg["secondary_numerator"]
                sec_den = agg["secondary_denominator"]
                sec_val = agg["secondary_rate_pct"]
                sec_status = "confirmed" if sec_val is not None else (sec_snap.status if sec_snap else "unavailable")

            raw_secondary_rate = sec_num / sec_den * 100 if sec_num is not None and sec_den else None
            meets_sec = check_secondary_limit(raw_secondary_rate, intent.secondary_operator, intent.secondary_limit_pct) if sec_status == "confirmed" else None

            # Primary metric calculation
            unit_val = (
                lim_terms.get("signed_contribution_usd")
                if lim_terms.get("signed_contribution_usd") is not None
                else (
                    intent.ad_contributions_usd.get(dl.ad_id)
                    if dl.ad_id in intent.ad_contributions_usd
                    else intent.outcome_value_usd
                )
            )
            cpo = compute_cost_per_outcome(total_spend, qual_out)
            nv = compute_net_value(qual_out, unit_val, intent.incentive_cost_usd, total_spend)

            is_block = bool(lim_terms.get("is_indivisible_block")) or intent.is_full_budget_alternative or intent.is_discrete_block
            block_price = (
                active_lim.max_spend_usd
                if (active_lim and is_block and active_lim.max_spend_usd is not None)
                else (intent.budget_usd if is_block else None)
            )

            if intent.objective == "net_value":
                p_name = "net_value"
                p_unit = "USD"
                if is_block and block_price is not None and qual_out is not None and unit_val is not None:
                    proj_o = project_block_outcomes(block_price, total_spend, qual_out, intent.rounding_mode)
                    p_val = compute_net_value(proj_o, unit_val, intent.incentive_cost_usd, block_price)
                else:
                    p_val = nv
            elif intent.objective == "max_confirmed_outcomes":
                p_name = "max_confirmed_outcomes"
                p_unit = "count"
                if is_block and block_price is not None and qual_out is not None:
                    p_val = float(project_block_outcomes(block_price, total_spend, qual_out, intent.rounding_mode) or 0)
                else:
                    p_val = float(qual_out) if qual_out is not None else None
            else:
                p_name = "cost_per_outcome"
                p_unit = "USD"
                p_val = cpo

            # Funnel & root cause
            funnel_map, diag = diagnose_candidate_funnel(
                delivery=dl,
                scope=sc,
                ad=ad,
                intent=intent,
                funnel_snaps=funnel_snaps,
                outcome_snap=out_snap,
                secondary_snap=sec_snap,
                creative_cleared=creative_ok,
                creative_clearance_reason=creative_reason,
                effective_ad_cap=eff_ad_cap,
            )
            funnel_diagnoses.append(diag)

            # Eligibility evaluation (note: max_spend_usd is None means uncapped at scope level)
            rej_reasons: list[str] = []
            if sc.eligible != 1:
                rej_reasons.append("ineligible_scope")
            if sc.max_spend_usd is not None and sc.max_spend_usd <= 0:
                rej_reasons.append("zero_scope_cap")
            if ad is None or ad.ad_source != "campaign":
                rej_reasons.append("non_campaign_ad")
            if eff_ad_cap is not None and eff_ad_cap <= 0:
                rej_reasons.append("zero_ad_limit")
            if active_lim and active_lim.remaining_capacity == 0:
                rej_reasons.append("no_remaining_capacity")
            if not creative_ok:
                rej_reasons.append("failed_creative_clearance")
            if out_status != "confirmed" or qual_out is None:
                rej_reasons.append(f"outcome_{out_status}")
            if sec_status != "confirmed" or meets_sec is not True:
                rej_reasons.append(f"secondary_{sec_status}" if meets_sec is None else "failed_secondary_limit")

            eligible_flag = len(rej_reasons) == 0

            # Stress / headroom analysis
            if sec_status == "confirmed":
                if sec_num is not None and sec_den is not None:
                    sec_counts_map[(dl.ad_id, dl.scope_id)] = (sec_num, sec_den)
                hr = compute_cohort_headroom(
                    sec_num, sec_den, intent.secondary_operator, intent.secondary_limit_pct
                )
                if hr.get("available"):
                    stress_tests.append(
                        {
                            "ad_variant_id": dl.ad_id,
                            "scope_id": dl.scope_id,
                            **hr,
                        }
                    )

            primary_status = out_status
            if p_val is None and out_status == "confirmed":
                primary_status = "unavailable"
            if p_val is not None and block_price is not None and is_block and p_name != "cost_per_outcome":
                primary_status = "projected"
            primary_detail = MetricDetail(name=p_name, value=p_val, unit=p_unit, status=primary_status)
            secondary_detail = SecondaryMetricDetail(
                name=intent.secondary_metric,
                value=sec_val,
                unit="percent",
                status=sec_status,
                operator=intent.secondary_operator,
                limit=intent.secondary_limit_pct,
                meets_limit=meets_sec,
            )

            scope_cap_val = sc.max_spend_usd if sc.max_spend_usd is not None else intent.budget_usd
            cand = CandidateEvaluation(
                ad_variant_id=dl.ad_id,
                scope_id=dl.scope_id,
                delivery_id=dl.delivery_id,
                country=sc.country,
                region=sc.region,
                audience=sc.audience,
                platform=sc.platform,
                channel=sc.channel,
                scope_eligible=sc.eligible == 1,
                scope_cap_usd=scope_cap_val,
                effective_ad_cap_usd=eff_ad_cap,
                creative_cleared=creative_ok,
                creative_clearance_reason=creative_reason,
                is_indivisible_block=is_block,
                block_price_usd=block_price,
                signed_contribution_per_outcome_usd=unit_val,
                spend_usd=total_spend,
                impressions=total_imp,
                clicks=total_clicks,
                qualifying_outcomes=qual_out,
                outcome_status=out_status,
                primary=primary_detail,
                secondary=secondary_detail,
                net_value_usd=nv,
                net_value_per_dollar=round(nv / total_spend, 4) if (nv is not None and total_spend > 0) else None,
                eligible_for_funding=eligible_flag,
                rejection_reasons=rej_reasons,
                funnel_stages=funnel_map,
                source_ids=diag.supporting_sources,
            )
            candidates.append(cand)

            decision_metrics.append(
                {
                    "ad_variant_id": dl.ad_id,
                    "scope": {"scope_id": dl.scope_id},
                    "spend_usd": total_spend,
                    "qualifying_outcomes": qual_out,
                    "primary": primary_detail.model_dump(),
                    "secondary": secondary_detail.model_dump(),
                }
            )

        self._trace(
            trace,
            node_id="creative_intel",
            tool_name="inspect_creatives_and_clearances",
            phase="Phase 8",
            t0=t0,
            summary=f"Evaluated creative clearances for {len(candidates)} deliveries ({sum(1 for c in candidates if not c.creative_cleared)} failed clearance).",
            outputs={"cleared": sum(1 for c in candidates if c.creative_cleared), "blocked": sum(1 for c in candidates if not c.creative_cleared)},
        )
        self._trace(
            trace,
            node_id="funnel_intel",
            tool_name="reconstruct_funnels_and_root_causes",
            phase="Phase 5",
            t0=t0,
            summary=f"Reconstructed {len(funnel_diagnoses)} customer funnels and diagnosed bottlenecks.",
            outputs={"diagnoses": len(funnel_diagnoses)},
        )

        # Step 8: Mathematical Optimization (Phase 7)
        t0 = time.perf_counter()
        opt_res = solve_allocation(candidates, intent)
        allocations = opt_res["allocations"]
        unallocated = opt_res["unallocated_budget_usd"]
        for a in allocations:
            cand = next(
                (c for c in candidates if c.ad_variant_id == a["ad_variant_id"] and c.scope_id == a["scope"]["scope_id"]),
                None,
            )
            if cand and cand.delivery_id:
                for delivery in grouped_dels[(cand.scope_id, cand.ad_variant_id)]:
                    if not is_delivery_refill_contaminated(ab_by_del.get(delivery.delivery_id, []))[0]:
                        add_ref(delivery.delivery_id, f"{cand.ad_variant_id} spent USD {delivery.spend_usd:g} in {cand.region or cand.scope_id}.")
        self._trace(
            trace,
            node_id="optimizer",
            tool_name="solve_constrained_allocation",
            phase="Phase 7",
            t0=t0,
            summary=f"Solver ({opt_res['solver_method']}): {len(allocations)} funded allocations, unallocated=${unallocated}.",
            inputs={"eligible_candidates": sum(1 for c in candidates if c.eligible_for_funding), "budget": intent.budget_usd},
            outputs={"allocations": allocations, "unallocated_budget_usd": unallocated},
        )

        # Step 9: Creative Recommendations & Experiments (Phase 8 & 9)
        t0 = time.perf_counter()
        best_ad_id = allocations[0]["ad_variant_id"] if allocations else (
            candidates[0].ad_variant_id if candidates else None
        )
        peer_deliveries = self.store.get_peer_deliveries_for_campaign(intent.campaign_id, intent.as_of)
        for pd_id in intent.explicit_delivery_refs:
            p_dl = self.store.get_delivery(pd_id, intent.as_of)
            if p_dl and all(x["delivery_id"] != pd_id for x in peer_deliveries):
                peer_deliveries.append(p_dl.model_dump())

        for pd in peer_deliveries:
            add_ref(pd["delivery_id"], f"Peer delivery {pd['delivery_id']} ({pd['ad_id']}) spent ${pd['spend_usd']}.")

        creative_recs, cre_refs = self.creative.build_creative_recommendations(
            intent=intent,
            ads=campaign_ads,
            video_segments=video_segs,
            deliveries_by_id=deliveries_by_id,
            peer_deliveries=peer_deliveries,
            best_ad_id=best_ad_id,
            ab_rows=ab_rows,
            question=req.question,
            funded_ad_ids={a["ad_variant_id"] for a in allocations},
        )
        for cr in cre_refs:
            add_ref(cr["source_id"], cr["detail"])

        comparisons, ab_refs = analyze_completed_ab_tests(ab_rows=ab_rows, store=self.store, intent=intent)
        for ar in ab_refs:
            add_ref(ar["source_id"], ar["detail"])

        proposed = build_proposed_experiment(
            intent=intent,
            available_after_rollout_usd=float(unallocated),
            test_specs=collected_test_specs,
            creative_recs=creative_recs,
            completed=comparisons,
        )
        if proposed:
            comparisons.append(proposed)

        self._trace(
            trace,
            node_id="experiment_intel",
            tool_name="analyze_ab_and_peer_experiments",
            phase="Phase 9",
            t0=t0,
            summary=f"Produced {len(creative_recs)} creative recs and {len(comparisons)} comparisons (completed + proposed).",
            outputs={"creative_recs": len(creative_recs), "comparisons": len(comparisons)},
        )

        # Step 10: Synthesize Rationale (Deterministic + optional LLM refinement)
        t0 = time.perf_counter()
        rationale = self._build_rationale(
            question=req.question,
            intent=intent,
            allocations=allocations,
            unallocated=unallocated,
            candidates=candidates,
            comparisons=comparisons,
            creative_recs=creative_recs,
            stress_tests=stress_tests,
            sec_counts=sec_counts_map,
        )
        self._trace(
            trace,
            node_id="synthesizer",
            tool_name="synthesize_decision_and_rationale",
            phase="Phase 10",
            t0=t0,
            summary="Synthesized grounded decision plan and concise rationale.",
            outputs={"rationale_len": len(rationale)},
        )

        plan = DecisionPlan(
            case_id=case_id,
            campaign_id=intent.campaign_id,
            as_of=intent.as_of,
            budget_usd=intent.budget_usd,
            intent=intent,
            allocations=allocations,
            unallocated_budget_usd=unallocated,
            decision_metrics=decision_metrics,
            creative_recommendations=creative_recs,
            comparisons=comparisons,
            evidence_refs=evidence_refs,
            rationale=rationale,
            candidates=candidates,
            funnel_diagnoses=funnel_diagnoses,
            stress_tests=stress_tests,
            trace=trace,
        )

        # Step 11: Independent Verification + Bounded Targeted Repair Loop
        t0 = time.perf_counter()
        verdict, checks = self.evaluator.evaluate(plan, request_override=req if (override_as_of or override_budget_usd is not None) else None)
        repairs = 0
        while verdict == "FAIL" and repairs < 2:
            repairs += 1
            plan = self._repair_plan(plan, checks)
            verdict, checks = self.evaluator.evaluate(plan, request_override=req if (override_as_of or override_budget_usd is not None) else None)
            self._trace(
                trace,
                node_id="verifier",
                tool_name="targeted_repair_loop",
                phase="Phase 10",
                status="repaired" if verdict == "PASS" else "warning",
                t0=t0,
                summary=f"Repair attempt #{repairs}: verdict={verdict}.",
            )

        plan.verification_verdict = verdict  # type: ignore[assignment]
        plan.verification_checks = checks
        plan.repair_attempts = repairs
        self._trace(
            trace,
            node_id="verifier",
            tool_name="independent_verification",
            phase="Phase 10",
            status="ok" if verdict == "PASS" else "failed",
            t0=t0,
            summary=f"Independent evaluator verdict={verdict} ({sum(1 for c in checks if c.passed)}/{len(checks)} checks passed).",
            outputs={"verdict": verdict, "checks": [c.model_dump() for c in checks]},
        )

        plan.trace = trace
        # Record elapsed wall time once because subordinate tool spans may overlap.
        self.usage.record(
            run_id=run_id,
            case_id=case_id,
            provider="local",
            model="deterministic-engine",
            input_tokens=0,
            output_tokens=0,
            latency_ms=(time.perf_counter() - started) * 1000,
            calls=len(trace),
            measured=True,
        )
        return plan

    def _repair_plan(self, plan: DecisionPlan, checks: list[Any]) -> DecisionPlan:
        """Targeted repair loop for any assertion failed by independent evaluator."""
        failed_names = {c.check_name for c in checks if not c.passed}
        if "budget_reconciliation" in failed_names or "allocation_eligibility_and_constraints" in failed_names:
            opt = solve_allocation(plan.candidates, plan.intent)
            plan.allocations = opt["allocations"]
            plan.unallocated_budget_usd = opt["unallocated_budget_usd"]
        if "comparison_and_test_feasibility" in failed_names:
            for c in plan.comparisons:
                if c.get("status") == "proposed" and "available_for_test_usd" in c:
                    c["available_for_test_usd"] = plan.unallocated_budget_usd
                    if c.get("estimated_cost_usd") is not None:
                        c["fits_budget"] = float(c["estimated_cost_usd"]) <= float(plan.unallocated_budget_usd) + 1e-9
        return plan

    def _build_rationale(
        self,
        *,
        question: str,
        intent: BusinessIntent,
        allocations: list[dict[str, Any]],
        unallocated: float,
        candidates: list[CandidateEvaluation],
        comparisons: list[dict[str, Any]],
        creative_recs: list[dict[str, Any]],
        stress_tests: list[dict[str, Any]],
        sec_counts: dict[tuple[str, str], tuple[int, int]],
    ) -> str:
        ql = question.lower()
        parts: list[str] = []
        funded_cands: list[CandidateEvaluation] = []
        for a in allocations:
            c = next((x for x in candidates if x.ad_variant_id == a["ad_variant_id"] and x.scope_id == a["scope"]["scope_id"]), None)
            if c:
                funded_cands.append(c)

        if not allocations:
            if intent.budget_usd <= 0:
                parts.append("Rollout budget is $0; focus on the analytical findings and recommended creative test.")
            else:
                parts.append(f"Hold the ${intent.budget_usd:g} budget unallocated because no eligible placement meets all cutoffs, clearances, and the {intent.secondary_metric} limit ({intent.secondary_operator} {intent.secondary_limit_pct:g}%).")
        else:
            alloc_descs = []
            for a in allocations:
                c = next((x for x in candidates if x.ad_variant_id == a["ad_variant_id"] and x.scope_id == a["scope"]["scope_id"]), None)
                loc = (c.region or a["scope"]["scope_id"]) if c else a["scope"]["scope_id"]
                metric_note = f"${c.primary.value:g}/outcome" if (c and c.primary.value is not None and intent.objective == "cost_per_outcome") else (f"net=${c.primary.value:g}" if (c and c.primary.value is not None and intent.objective == "net_value") else "")
                alloc_descs.append(f"{a['ad_variant_id']} in {loc} (${a['allocation_usd']:g}" + (f", {metric_note}" if metric_note else "") + ")")
            parts.append("Fund " + "; ".join(alloc_descs) + ".")
            if unallocated > 0:
                parts.append(f"Leave ${unallocated:g} unallocated after binding caps and guardrails.")

        for comparison in comparisons:
            if comparison["status"] == "analyzed" and "prevent crediting the opening" in comparison["finding"]:
                parts.append(f"{comparison['comparison_id']} cannot isolate the opening because assignment or pacing differed.")
            elif comparison["status"] == "analyzed" and "compares whole ads" in comparison["finding"]:
                parts.append(f"{comparison['comparison_id']} supports comparing whole variants. Its creative changes cannot be credited separately.")

        # Specific sub-question quantitative answers
        if "per $100" in ql and funded_cands:
            rates = [
                f"{c.ad_variant_id} ({c.region or c.scope_id}): {(c.qualifying_outcomes or 0) / c.spend_usd * 100:.2f} per $100"
                for c in funded_cands if c.spend_usd > 0
            ]
            if rates:
                parts.append("Outcomes per $100 historical spend: " + ", ".join(rates) + ".")

        if "combined" in ql and len(funded_cands) >= 2:
            tot_out = sum(c.qualifying_outcomes or 0 for c in funded_cands)
            nums = [sec_counts.get((c.ad_variant_id, c.scope_id), (0, 0)) for c in funded_cands]
            sn = sum(x[0] for x in nums)
            sd = sum(x[1] for x in nums)
            comb_rate = f"{(sn / sd * 100):.2f}% ({sn}/{sd})" if sd > 0 else "unavailable"
            parts.append(f"Combined cohort total: {tot_out} qualifying outcomes; combined {intent.secondary_metric} = {comb_rate}.")

        if (intent.needs_stress_test or "cushion" in ql or "percentage-point" in ql or "percentage point" in ql) and funded_cands:
            st_notes = []
            for c in funded_cands:
                st = next((s for s in stress_tests if s["ad_variant_id"] == c.ad_variant_id and s["scope_id"] == c.scope_id), None)
                if st:
                    if "plus_one_adverse_rate_pct" in st:
                        st_notes.append(
                            f"{c.ad_variant_id}/{c.region or c.scope_id}: rate={st['current_rate_pct']}%, cushion={st['cushion_pp']}pp, +1 adverse={st['plus_one_adverse_rate_pct']}% (passes={st['plus_one_passes']}, max_allowed={st['max_adverse_events_allowed']})"
                        )
                    elif "minus_one_success_rate_pct" in st:
                        st_notes.append(
                            f"{c.ad_variant_id}/{c.region or c.scope_id}: rate={st['current_rate_pct']}%, cushion={st['cushion_pp']}pp, -1 verified={st['minus_one_success_rate_pct']}% (passes={st['minus_one_passes']})"
                        )
            if st_notes:
                parts.append("Stress & headroom: " + "; ".join(st_notes) + ".")

        if ("reversed" in ql or "dollar impact" in ql) and funded_cands:
            uvals = [c.signed_contribution_per_outcome_usd for c in funded_cands if c.signed_contribution_per_outcome_usd is not None]
            if uvals:
                impact = uvals[0] - intent.incentive_cost_usd
                parts.append(f"Reversing one credited outcome reduces net contribution by ${impact:g}.")

        if ("another dollar" in ql or "still have room" in ql) and funded_cands:
            room_cands = [
                f"{c.scope_id} ({c.region}) has ${round(min(c.scope_cap_usd, c.effective_ad_cap_usd if c.effective_ad_cap_usd is not None else c.scope_cap_usd) - next(a['allocation_usd'] for a in allocations if a['ad_variant_id'] == c.ad_variant_id and a['scope']['scope_id'] == c.scope_id), 2):g} remaining cap"
                for c in funded_cands
                if min(c.scope_cap_usd, c.effective_ad_cap_usd if c.effective_ad_cap_usd is not None else c.scope_cap_usd) - next((a["allocation_usd"] for a in allocations if a["ad_variant_id"] == c.ad_variant_id and a["scope"]["scope_id"] == c.scope_id), 0) > 0.01
            ]
            if room_cands:
                parts.append("Additional spend room: " + ", ".join(room_cands) + ".")

        # Highlight key rejected high-performers (root-cause explanation)
        blocked_winners = [
            c for c in candidates
            if not c.eligible_for_funding and c.qualifying_outcomes is not None and c.qualifying_outcomes > 0
        ]
        blocked_winners.sort(key=lambda x: -(x.qualifying_outcomes or 0))
        if blocked_winners:
            bw = blocked_winners[0]
            parts.append(
                f"Rejected {bw.ad_variant_id} in {bw.region or bw.scope_id} ({', '.join(bw.rejection_reasons)})."
            )

        for rec in creative_recs:
            if rec.get("peer_ad_id"):
                parts.append(rec["reason"])

        # Add proposed test feasibility summary if applicable
        for comp in comparisons:
            if comp.get("status") == "proposed" and "fits_budget" in comp:
                fit_txt = "fits" if comp["fits_budget"] else "exceeds"
                parts.append(
                    f"Proposed test (${comp.get('estimated_cost_usd'):g}) {fit_txt} the ${comp.get('available_for_test_usd'):g} post-rollout balance"
                    + (f" (fits_deadline={comp['fits_deadline']}, result_date={comp.get('result_date')})." if "fits_deadline" in comp else ".")
                )
                if comp.get("affordable_per_arm_usd") is not None:
                    margin = comp["budget_margin_usd"]
                    headroom = f"USD {margin:g} remains" if margin >= 0 else f"USD {-margin:g} more is needed"
                    parts.append(f"The balance supports USD {comp['affordable_per_arm_usd']:g} per arm after the setup charge. {headroom} against the proposed full test cost.")
        return " ".join(parts)

    def answer_followup(self, case_id: str, user_question: str) -> dict[str, Any]:
        """Interactive Q&A tool-calling handler for Agent Workspace natural-language queries."""
        plan = self.solve_case(case_id, run_id="workspace_qa")
        ql = user_question.lower()

        # Check what-if budget override in follow-up question
        import re
        m_bud = re.search(r"budget\s+(?:of|were|was|increased\s+to|is)\s+\$([\d,]+(?:\.\d+)?)", ql)
        if m_bud:
            new_b = float(m_bud.group(1).replace(",", ""))
            sim_plan = self.solve_case(case_id, run_id="workspace_whatif", override_budget_usd=new_b)
            return {
                "answer": f"Under a simulated ${new_b:g} budget: {sim_plan.rationale}",
                "tools_invoked": ["compile_business_intent", "solve_constrained_allocation", "independent_verification"],
                "plan": sim_plan.model_dump(),
            }

        topic = None
        if self.settings.enable_llm_synthesis:
            model_started = time.perf_counter()
            classified = self.provider.complete_json(
                run_id="workspace_qa", case_id=case_id,
                system_prompt=(PROMPTS_DIR / "followup_routing.txt").read_text(encoding="utf-8"),
                user_prompt=user_question[:1200],
            )
            if isinstance(classified, dict) and classified.get("topic") in (
                "rejected", "budget", "creative", "experiment", "summary",
            ):
                topic = classified["topic"]
                plan.trace.append(TraceStep(
                    step_id=f"step_{len(plan.trace)+1:02d}", node_id="intent_compiler",
                    tool_name="model_classify_followup", phase="Interactive", status="ok",
                    duration_ms=round((time.perf_counter() - model_started) * 1000, 2),
                    summary=f"Provider or cached response classified question as {topic}.",
                    outputs={"topic": topic},
                ))

        if topic == "rejected" or (topic is None and any(k in ql for k in ["reject", "cheapest", "why not", "excluded"])):
            rejs = [c for c in plan.candidates if not c.eligible_for_funding]
            lines = [
                f"- {c.ad_variant_id} ({c.region or c.scope_id}): CPO=${c.primary.value}, {c.secondary.name}={c.secondary.value}% ({c.secondary.status}), rejected due to {', '.join(c.rejection_reasons)}."
                for c in rejs[:6]
            ]
            return {
                "answer": "Rejected candidates and verified root causes:\n" + ("\n".join(lines) if lines else "None rejected."),
                "tools_invoked": ["retrieve_reports_and_limits", "reconstruct_funnels_and_root_causes", "inspect_creatives_and_clearances"],
                "plan": plan.model_dump(),
            }

        if topic == "budget" or (topic is None and any(k in ql for k in ["unallocated", "remaining", "prevent", "cap", "left"])):
            return {
                "answer": f"Unallocated budget is ${plan.unallocated_budget_usd:g}. {plan.rationale}",
                "tools_invoked": ["solve_constrained_allocation", "independent_verification"],
                "plan": plan.model_dump(),
            }

        if topic == "creative" or (topic is None and any(k in ql for k in ["video", "creative", "image", "copy", "edit", "timestamp"])):
            if plan.creative_recommendations:
                recs_txt = "; ".join(f"{r['ad_variant_id']} [{r.get('reference')}]: {r['proposed_change']}" for r in plan.creative_recommendations)
                return {
                    "answer": f"Creative intelligence findings: {recs_txt}",
                    "tools_invoked": ["inspect_creatives_and_clearances", "video_segment_metrics"],
                    "plan": plan.model_dump(),
                }

        if topic == "experiment" or (topic is None and any(k in ql for k in ["experiment", "a/b", "test", "reliable", "confound"])):
            if plan.comparisons:
                comp_txt = "; ".join(f"[{c['status']}] {c.get('finding') or c.get('decision_rule')}" for c in plan.comparisons)
                return {
                    "answer": f"Experiment analysis: {comp_txt}",
                    "tools_invoked": ["analyze_ab_and_peer_experiments"],
                    "plan": plan.model_dump(),
                }

        return {
            "answer": plan.rationale,
            "tools_invoked": [s.tool_name for s in plan.trace],
            "plan": plan.model_dump(),
        }

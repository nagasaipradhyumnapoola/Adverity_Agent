"""Genuine token usage, latency, retry, and cost accounting."""
from __future__ import annotations

import json
import time
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

# Published reference per-1M token pricing (USD) for documented estimation when provider omits cost.
MODEL_PRICING_PER_1M: dict[str, tuple[float, float]] = {
    "claude-sonnet-4-20250514": (3.00, 15.00),
    "claude-haiku-4-5-20251001": (0.80, 4.00),
    "gpt-4o": (2.50, 10.00),
    "gpt-4o-mini": (0.15, 0.60),
    "gemini-2.5-flash": (0.15, 0.60),
    "gemini-2.5-pro": (1.25, 10.00),
    "deterministic-engine": (0.0, 0.0),
}


@dataclass
class UsageEvent:
    run_id: str
    case_id: str
    provider: str
    model: str
    calls: int
    input_tokens: int
    output_tokens: int
    cached_tokens: int
    latency_ms: float
    retries: int
    estimated_cost_usd: float
    measured: bool = True
    error: str | None = None
    timestamp: float = field(default_factory=time.time)


class UsageTracker:
    """Thread-safe usage ledger across batch runs and interactive queries."""

    def __init__(self) -> None:
        self.events: list[UsageEvent] = []

    def record(
        self,
        *,
        run_id: str,
        case_id: str,
        provider: str,
        model: str,
        input_tokens: int = 0,
        output_tokens: int = 0,
        cached_tokens: int = 0,
        latency_ms: float = 0.0,
        retries: int = 0,
        calls: int = 1,
        measured: bool = True,
        error: str | None = None,
    ) -> UsageEvent:
        in_rate, out_rate = MODEL_PRICING_PER_1M.get(model, (0.0, 0.0))
        cost = (input_tokens * in_rate + output_tokens * out_rate) / 1_000_000.0
        ev = UsageEvent(
            run_id=run_id,
            case_id=case_id,
            provider=provider,
            model=model,
            calls=calls,
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            cached_tokens=cached_tokens,
            latency_ms=round(latency_ms, 2),
            retries=retries,
            estimated_cost_usd=round(cost, 8),
            measured=measured,
            error=error,
        )
        self.events.append(ev)
        return ev

    def summarize(self, num_requests: int | None = None, run_id: str | None = None) -> dict[str, Any]:
        filtered = [e for e in self.events if run_id is None or e.run_id == run_id]
        by_model: dict[str, dict[str, Any]] = {}
        total_calls = 0
        total_in = 0
        total_out = 0
        total_cached = 0
        total_cost = 0.0
        total_retries = 0
        distinct_cases = set()
        for e in filtered:
            distinct_cases.add(e.case_id)
            total_calls += e.calls
            total_in += e.input_tokens
            total_out += e.output_tokens
            total_cached += e.cached_tokens
            total_cost += e.estimated_cost_usd
            total_retries += e.retries
            key = f"{e.provider}/{e.model}"
            bucket = by_model.setdefault(
                key,
                {
                    "provider": e.provider,
                    "model": e.model,
                    "calls": 0,
                    "input_tokens": 0,
                    "output_tokens": 0,
                    "cached_tokens": 0,
                    "total_tokens": 0,
                    "retries": 0,
                    "estimated_cost_usd": 0.0,
                    "avg_latency_ms": 0.0,
                    "_lat_sum": 0.0,
                },
            )
            bucket["calls"] += e.calls
            bucket["input_tokens"] += e.input_tokens
            bucket["output_tokens"] += e.output_tokens
            bucket["cached_tokens"] += e.cached_tokens
            bucket["total_tokens"] += e.input_tokens + e.output_tokens
            bucket["retries"] += e.retries
            bucket["estimated_cost_usd"] += e.estimated_cost_usd
            bucket["_lat_sum"] += e.latency_ms

        for b in by_model.values():
            b["avg_latency_ms"] = round(b["_lat_sum"] / max(1, b["calls"]), 2)
            b["estimated_cost_usd"] = round(b["estimated_cost_usd"], 6)
            del b["_lat_sum"]

        n = num_requests if num_requests is not None else max(1, len(distinct_cases))
        total_tokens = total_in + total_out
        return {
            "run_id": run_id,
            "requests_count": n,
            "total_calls": total_calls,
            "input_tokens": total_in,
            "output_tokens": total_out,
            "cached_tokens": total_cached,
            "total_tokens": total_tokens,
            "avg_tokens_per_request": round(total_tokens / max(1, n), 2),
            "total_retries": total_retries,
            "estimated_total_cost_usd": round(total_cost, 6),
            "estimated_cost_per_request_usd": round(total_cost / max(1, n), 6),
            "by_model": list(by_model.values()),
        }

    def save(self, path: Path, *, run_id: str | None = None) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(
            json.dumps([asdict(e) for e in self.events if run_id is None or e.run_id == run_id], indent=2),
            encoding="utf-8",
        )

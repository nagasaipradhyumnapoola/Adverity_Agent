"""Provider-independent LLM adapter with genuine availability checks and no fabricated AI outputs."""
from __future__ import annotations

import hashlib
import json
import time
from typing import Any

import httpx

from backend.config import CACHE_DIR, Settings, get_settings
from backend.providers.usage import MODEL_PRICING_PER_1M, UsageTracker


class ModelProvider:
    """Routes optional LLM synthesis/Q&A requests to configured providers with caching and accounting."""

    def __init__(self, settings: Settings | None = None, usage: UsageTracker | None = None) -> None:
        self.settings = settings or get_settings()
        self.usage = usage or UsageTracker()
        self.cache_dir = CACHE_DIR / "llm"
        self.cache_dir.mkdir(parents=True, exist_ok=True)

    def detect_available_provider(self) -> tuple[str, str] | None:
        """Choose a configured remote provider or discover a running local Ollama model."""
        if not self.settings.enable_llm_synthesis or self.settings.provider == "deterministic":
            return None
        pref = (self.settings.provider or "auto").lower()
        if pref in ("auto", "anthropic") and self.settings.anthropic_api_key:
            return ("anthropic", self.settings.reasoning_model)
        if pref in ("auto", "openai") and self.settings.openai_api_key:
            return ("openai", self.settings.reasoning_model)
        if pref in ("auto", "gemini") and self.settings.gemini_api_key:
            return ("gemini", self.settings.reasoning_model)
        # Check Ollama HTTP reachability with short timeout
        if pref in ("auto", "ollama") and self.settings.ollama_base_url:
            try:
                r = httpx.get(f"{self.settings.ollama_base_url}/api/tags", timeout=1.0)
                if r.status_code == 200:
                    models = [m.get("name") for m in r.json().get("models", [])]
                    if models:
                        chosen = self.settings.reasoning_model
                        return ("ollama", chosen if chosen in models else models[0])
            except Exception:
                pass
        return None

    def complete_json(
        self,
        *,
        run_id: str,
        case_id: str,
        system_prompt: str,
        user_prompt: str,
        model: str | None = None,
    ) -> dict[str, Any] | None:
        """Executes a real model call if a live provider is enabled and reachable; otherwise returns None."""
        avail = self.detect_available_provider()
        if avail is None:
            return None

        provider, default_model = avail
        chosen_model = model or default_model
        cache_key = hashlib.sha256(
            json.dumps(
                {"p": provider, "m": chosen_model, "s": system_prompt, "u": user_prompt},
                sort_keys=True,
            ).encode("utf-8")
        ).hexdigest()
        cache_file = self.cache_dir / f"{cache_key}.json"
        if self.settings.cache_enabled and cache_file.exists():
            cached = json.loads(cache_file.read_text(encoding="utf-8"))
            self.usage.record(
                run_id=run_id,
                case_id=case_id,
                provider=provider,
                model=chosen_model,
                input_tokens=0,
                output_tokens=0,
                cached_tokens=cached.get("input_tokens", 0),
                latency_ms=0.5,
                calls=0,
            )
            return cached.get("payload")

        max_output_tokens = 96
        input_upper_bound = len((system_prompt + user_prompt).encode("utf-8")) + 64
        if provider == "ollama":
            input_rate, output_rate = 0.0, 0.0
        else:
            if chosen_model not in MODEL_PRICING_PER_1M:
                return None
            input_rate, output_rate = MODEL_PRICING_PER_1M[chosen_model]
        usage_so_far = self.usage.summarize()
        estimated_call_cost = (input_upper_bound * input_rate + max_output_tokens * output_rate) / 1e6
        estimated_call_tokens = input_upper_bound + max_output_tokens
        if (usage_so_far["total_tokens"] + estimated_call_tokens > self.settings.token_budget
                or (provider != "ollama" and usage_so_far["estimated_total_cost_usd"] + estimated_call_cost > self.settings.cost_budget_usd)):
            return None

        t0 = time.perf_counter()
        retries = 0
        last_err: str | None = None
        # Avoid multiplying worst-case usage when an external provider times out after accepting a request.
        attempts = self.settings.max_retries + 1 if provider == "ollama" else 1
        for attempt in range(attempts):
            try:
                if provider == "anthropic":
                    import anthropic

                    client = anthropic.Anthropic(
                        api_key=self.settings.anthropic_api_key,
                        base_url=self.settings.anthropic_base_url or None,
                        timeout=self.settings.request_timeout_s,
                        max_retries=0,
                    )
                    resp = client.messages.create(
                        model=chosen_model,
                        max_tokens=max_output_tokens,
                        system=system_prompt,
                        messages=[{"role": "user", "content": user_prompt}],
                    )
                    text = resp.content[0].text
                    in_tok = getattr(resp.usage, "input_tokens", 0)
                    out_tok = getattr(resp.usage, "output_tokens", 0)
                elif provider == "openai":
                    import openai

                    client = openai.OpenAI(
                        api_key=self.settings.openai_api_key,
                        base_url=self.settings.openai_base_url or None,
                        timeout=self.settings.request_timeout_s,
                        max_retries=0,
                    )
                    resp = client.chat.completions.create(
                        model=chosen_model,
                        messages=[
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_prompt},
                        ],
                        response_format={"type": "json_object"},
                        max_completion_tokens=max_output_tokens,
                    )
                    text = resp.choices[0].message.content or "{}"
                    in_tok = getattr(resp.usage, "prompt_tokens", 0)
                    out_tok = getattr(resp.usage, "completion_tokens", 0)
                elif provider == "gemini":
                    response = httpx.post(
                        f"https://generativelanguage.googleapis.com/v1beta/models/{chosen_model}:generateContent",
                        headers={"x-goog-api-key": self.settings.gemini_api_key},
                        json={
                            "systemInstruction": {"parts": [{"text": system_prompt}]},
                            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
                            "generationConfig": {"responseMimeType": "application/json", "maxOutputTokens": max_output_tokens},
                        },
                        timeout=self.settings.request_timeout_s,
                    )
                    response.raise_for_status()
                    data = response.json()
                    text = data["candidates"][0]["content"]["parts"][0]["text"]
                    usage = data.get("usageMetadata", {})
                    in_tok = int(usage.get("promptTokenCount", 0))
                    out_tok = int(usage.get("candidatesTokenCount", 0)) + int(usage.get("thoughtsTokenCount", 0))
                else:
                    r = httpx.post(
                        f"{self.settings.ollama_base_url.rstrip('/')}/api/chat",
                        json={
                            "model": chosen_model,
                            "messages": [
                                {"role": "system", "content": system_prompt},
                                {"role": "user", "content": user_prompt},
                            ],
                            "stream": False,
                            "format": "json",
                            "options": {"num_predict": max_output_tokens},
                        },
                        timeout=self.settings.request_timeout_s,
                    )
                    r.raise_for_status()
                    data = r.json()
                    text = data.get("message", {}).get("content", "{}")
                    in_tok = int(data.get("prompt_eval_count", 0))
                    out_tok = int(data.get("eval_count", 0))

                latency = (time.perf_counter() - t0) * 1000.0
                self.usage.record(
                    run_id=run_id,
                    case_id=case_id,
                    provider=provider,
                    model=chosen_model,
                    input_tokens=in_tok,
                    output_tokens=out_tok,
                    latency_ms=latency,
                    retries=retries,
                    calls=attempt + 1,
                )
                try:
                    payload = json.loads(text)
                except ValueError:
                    return None
                if not isinstance(payload, dict):
                    return None
                if self.settings.cache_enabled:
                    cache_file.write_text(
                        json.dumps({"input_tokens": in_tok, "output_tokens": out_tok, "payload": payload}),
                        encoding="utf-8",
                    )
                return payload
            except Exception as exc:
                last_err = type(exc).__name__
                if attempt + 1 < attempts:
                    retries += 1
                    time.sleep(0.25 * (2**attempt))

        self.usage.record(
            run_id=run_id,
            case_id=case_id,
            provider=provider,
            model=chosen_model,
            latency_ms=(time.perf_counter() - t0) * 1000.0,
            retries=retries,
            calls=attempts,
            measured=False,
            error=last_err,
        )
        return None

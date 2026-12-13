"""Configuration and path resolution for Adverity Agent."""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

CODE_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = CODE_DIR.parent


def _resolve_dataset_dir() -> Path:
    env_dir = os.getenv("ADVERITY_DATASET_DIR", "").strip()
    candidates = [
        Path(env_dir) if env_dir else None,
        CODE_DIR / "dataset",
        CODE_DIR.parent / "dataset",
        Path.cwd() / "dataset",
        Path.cwd().parent / "dataset",
    ]
    for cand in candidates:
        if cand is not None and cand.exists():
            return cand.resolve()
    return REPO_ROOT / "dataset"


DATASET_DIR = _resolve_dataset_dir()
if not (REPO_ROOT / "dataset").exists() and (Path.cwd() / "dataset").exists():
    REPO_ROOT = Path.cwd().resolve()
CACHE_DIR = CODE_DIR / ".cache"
TRACES_DIR = CODE_DIR / "traces"
EVALUATION_DIR = CODE_DIR / "evaluation"
PROMPTS_DIR = CODE_DIR / "prompts"


@dataclass
class Settings:
    """Runtime settings loaded from environment variables."""

    reasoning_model: str = os.getenv("ADVERITY_REASONING_MODEL", "claude-sonnet-4-20250514")
    extraction_model: str = os.getenv("ADVERITY_EXTRACTION_MODEL", "claude-haiku-4-5-20251001")
    multimodal_model: str = os.getenv("ADVERITY_MULTIMODAL_MODEL", "claude-sonnet-4-20250514")
    semantic_evaluator_model: str = os.getenv("ADVERITY_EVALUATOR_MODEL", "")
    provider: str = os.getenv("ADVERITY_PROVIDER", "auto")
    anthropic_api_key: str = os.getenv("ANTHROPIC_API_KEY", "") or os.getenv("ANTHROPIC_AUTH_TOKEN", "")
    anthropic_base_url: str = os.getenv("ANTHROPIC_BASE_URL", "")
    openai_api_key: str = os.getenv("OPENAI_API_KEY", "")
    openai_base_url: str = os.getenv("OPENAI_BASE_URL", "")
    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "")
    ollama_base_url: str = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
    request_timeout_s: float = float(os.getenv("ADVERITY_TIMEOUT_S", "30.0"))
    max_retries: int = int(os.getenv("ADVERITY_MAX_RETRIES", "2"))
    max_concurrency: int = int(os.getenv("ADVERITY_MAX_CONCURRENCY", "8"))
    token_budget: int = int(os.getenv("ADVERITY_TOKEN_BUDGET", "5000000"))
    cost_budget_usd: float = float(os.getenv("ADVERITY_COST_BUDGET_USD", "25.0"))
    enable_llm_synthesis: bool = os.getenv("ADVERITY_ENABLE_LLM", "0") == "1"
    cache_enabled: bool = os.getenv("ADVERITY_CACHE_ENABLED", "1") == "1"
    version: str = "1.0.0"

    def _mask_key(self, val: str) -> str | None:
        if not val:
            return None
        return f"••••{val[-4:]}" if len(val) >= 4 else "••••"

    def active_mode(self) -> str:
        if not self.enable_llm_synthesis or self.provider == "deterministic":
            return "local/deterministic-engine"
        if self.provider != "auto":
            return f"{self.provider}/{self.reasoning_model}"
        if self.anthropic_api_key:
            return f"anthropic/{self.reasoning_model}"
        if self.openai_api_key:
            return f"openai/{self.reasoning_model}"
        if self.gemini_api_key:
            return f"gemini/{self.reasoning_model}"
        return "local/deterministic-engine"

    def provider_status(self) -> dict[str, object]:
        return {
            "active_mode": self.active_mode(),
            "provider_mode": self.provider,
            "enable_llm_synthesis": self.enable_llm_synthesis,
            "reasoning_model": self.reasoning_model,
            "extraction_model": self.extraction_model,
            "multimodal_model": self.multimodal_model,
            "anthropic_configured": bool(self.anthropic_api_key),
            "anthropic_key_hint": self._mask_key(self.anthropic_api_key),
            "openai_configured": bool(self.openai_api_key),
            "openai_key_hint": self._mask_key(self.openai_api_key),
            "gemini_configured": bool(self.gemini_api_key),
            "gemini_key_hint": self._mask_key(self.gemini_api_key),
            "ollama_base_url": self.ollama_base_url,
            "max_concurrency": self.max_concurrency,
            "token_budget": self.token_budget,
            "cost_budget_usd": self.cost_budget_usd,
            "cache_enabled": self.cache_enabled,
        }


def get_settings() -> Settings:
    return Settings()

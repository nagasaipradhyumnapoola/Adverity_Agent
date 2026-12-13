import React, { useEffect, useState } from "react";
import { KeyRound, RefreshCw, Save, Shield, Trash2 } from "lucide-react";
import { api } from "../api";

interface Props {
  datasetStatus: Record<string, unknown> | null;
  onDatasetChanged: () => void;
}

export const SettingsView: React.FC<Props> = ({ datasetStatus, onDatasetChanged }) => {
  const [settings, setSettings] = useState<Record<string, unknown> | null>(null);
  const [provider, setProvider] = useState<string>("auto");
  const [reasoningModel, setReasoningModel] = useState<string>("claude-sonnet-4-20250514");
  const [extractionModel, setExtractionModel] = useState<string>("claude-haiku-4-5-20251001");
  const [multimodalModel, setMultimodalModel] = useState<string>("claude-sonnet-4-20250514");
  const [ollamaUrl, setOllamaUrl] = useState<string>("http://localhost:11434");

  const [anthropicKey, setAnthropicKey] = useState<string>("");
  const [openaiKey, setOpenaiKey] = useState<string>("");
  const [geminiKey, setGeminiKey] = useState<string>("");
  const [persistEnv, setPersistEnv] = useState<boolean>(false);

  const [concurrency, setConcurrency] = useState<number>(8);
  const [tokenBudget, setTokenBudget] = useState<number>(5000000);
  const [costBudget, setCostBudget] = useState<number>(25.0);
  const [cacheEnabled, setCacheEnabled] = useState<boolean>(true);
  const [llmEnabled, setLlmEnabled] = useState<boolean>(false);

  const [saving, setSaving] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [notice, setNotice] = useState<string>("");

  const syncFromServer = (s: Record<string, unknown>) => {
    setSettings(s);
    if (typeof s.provider_mode === "string") setProvider(s.provider_mode);
    if (typeof s.reasoning_model === "string") setReasoningModel(s.reasoning_model);
    if (typeof s.extraction_model === "string") setExtractionModel(s.extraction_model);
    if (typeof s.multimodal_model === "string") setMultimodalModel(s.multimodal_model);
    if (typeof s.ollama_base_url === "string") setOllamaUrl(s.ollama_base_url);
    if (typeof s.max_concurrency === "number") setConcurrency(s.max_concurrency);
    if (typeof s.token_budget === "number") setTokenBudget(s.token_budget);
    if (typeof s.cost_budget_usd === "number") setCostBudget(s.cost_budget_usd);
    if (typeof s.cache_enabled === "boolean") setCacheEnabled(s.cache_enabled);
    if (typeof s.enable_llm_synthesis === "boolean") setLlmEnabled(s.enable_llm_synthesis);
  };

  useEffect(() => {
    api.getSettings().then(syncFromServer).catch(() => {});
  }, []);

  const saveSettings = async () => {
    setSaving(true);
    setNotice("");
    try {
      const updated = await api.updateSettings({
        provider,
        reasoning_model: reasoningModel,
        extraction_model: extractionModel,
        multimodal_model: multimodalModel,
        ollama_base_url: ollamaUrl,
        anthropic_api_key: anthropicKey || undefined,
        openai_api_key: openaiKey || undefined,
        gemini_api_key: geminiKey || undefined,
        max_concurrency: concurrency,
        token_budget: tokenBudget,
        cost_budget_usd: costBudget,
        cache_enabled: cacheEnabled,
        enable_llm_synthesis: llmEnabled,
        persist_to_local_env: persistEnv,
      });
      syncFromServer(updated);
      // Clear secret fields from browser memory immediately after server receipt
      setAnthropicKey("");
      setOpenaiKey("");
      setGeminiKey("");
      setNotice(
        persistEnv
          ? "Runtime settings & API keys saved server-side (and written to untracked local .env)."
          : "Runtime settings & API keys updated cleanly in server memory."
      );
    } finally {
      setSaving(false);
    }
  };

  const clearKey = async (target: "anthropic" | "openai" | "gemini") => {
    setSaving(true);
    try {
      const payload =
        target === "anthropic"
          ? { clear_anthropic_key: true }
          : target === "openai"
          ? { clear_openai_key: true }
          : { clear_gemini_key: true };
      const updated = await api.updateSettings(payload);
      syncFromServer(updated);
      setNotice(`Cleared ${target} key from server runtime.`);
    } finally {
      setSaving(false);
    }
  };

  const reloadData = async () => {
    setReloading(true);
    setNotice("");
    try {
      await api.reloadDataset();
      onDatasetChanged();
      setNotice("Dataset reloaded cleanly from disk.");
    } finally {
      setReloading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="font-editorial text-3xl sm:text-4xl font-bold text-[#F5F5F5]">
          Settings, API Keys &amp; Provider Controls
        </h1>
        <p className="text-sm text-[#A3A3A3] mt-1">
          Configure provider API keys, model IDs, concurrency bounds, and dataset caching. API keys stay strictly
          server-side, are masked on return, and are excluded from browser storage, Git, and submission zips.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Server-Side API Key Vault & Provider Routing */}
        <div className="lg:col-span-7 glass-frosted rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-xl font-bold text-[#F5F5F5] flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#FFFFFF]" />
              Server-Side API Keys &amp; Models
            </h2>
            <span className="text-xs px-2.5 py-1 rounded-lg bg-white/[0.06] text-[#E5E5E5] tabular-nums">
              {String(settings?.active_mode ?? "local/deterministic-engine")}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-[#A3A3A3] font-medium">Provider Mode</span>
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#161616] text-[#F5F5F5]"
              >
                <option value="auto">auto (use configured key else deterministic)</option>
                <option value="deterministic">deterministic only ($0.00)</option>
                <option value="anthropic">anthropic</option>
                <option value="openai">openai</option>
                <option value="gemini">gemini</option>
                <option value="ollama">ollama (local)</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[#A3A3A3] font-medium">Reasoning Model</span>
              <input
                value={reasoningModel}
                onChange={(e) => setReasoningModel(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#161616] text-[#F5F5F5]"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[#A3A3A3] font-medium">Extraction Model</span>
              <input
                value={extractionModel}
                onChange={(e) => setExtractionModel(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#161616] text-[#F5F5F5]"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[#A3A3A3] font-medium">Multimodal Model</span>
              <input
                value={multimodalModel}
                onChange={(e) => setMultimodalModel(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#161616] text-[#F5F5F5]"
              />
            </label>
          </div>

          {/* Password-masked API key inputs (cleared immediately after submit) */}
          <div className="space-y-3 pt-2 border-t border-white/[0.06] text-xs">
            {[
              {
                id: "anthropic" as const,
                label: "Anthropic API Key",
                placeholder: "sk-ant-...",
                value: anthropicKey,
                setter: setAnthropicKey,
                configured: Boolean(settings?.anthropic_configured),
                hint: settings?.anthropic_key_hint ? String(settings.anthropic_key_hint) : null,
              },
              {
                id: "openai" as const,
                label: "OpenAI API Key",
                placeholder: "sk-...",
                value: openaiKey,
                setter: setOpenaiKey,
                configured: Boolean(settings?.openai_configured),
                hint: settings?.openai_key_hint ? String(settings.openai_key_hint) : null,
              },
              {
                id: "gemini" as const,
                label: "Gemini API Key",
                placeholder: "AIza...",
                value: geminiKey,
                setter: setGeminiKey,
                configured: Boolean(settings?.gemini_configured),
                hint: settings?.gemini_key_hint ? String(settings.gemini_key_hint) : null,
              },
            ].map((field) => (
              <div key={field.id} className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[#A3A3A3] font-medium">{field.label}</span>
                  <div className="flex items-center gap-2">
                    <span className={field.configured ? "text-[#E5E5E5] font-medium" : "text-[#6B6B6B]"}>
                      {field.configured ? `Set (${field.hint ?? "••••"})` : "Not configured"}
                    </span>
                    {field.configured && (
                      <button
                        type="button"
                        onClick={() => clearKey(field.id)}
                        className="text-[#A3A3A3] hover:text-white inline-flex items-center gap-1"
                        title={`Clear ${field.label}`}
                      >
                        <Trash2 className="w-3 h-3" /> Clear
                      </button>
                    )}
                  </div>
                </div>
                <input
                  type="password"
                  autoComplete="off"
                  value={field.value}
                  onChange={(e) => field.setter(e.target.value)}
                  placeholder={field.configured ? "Enter new key to replace existing server key" : field.placeholder}
                  className="w-full px-3 py-2 rounded-lg bg-[#161616] text-[#F5F5F5] placeholder:text-[#6B6B6B]"
                />
              </div>
            ))}

            <label className="block space-y-1">
              <span className="text-[#A3A3A3] font-medium">Ollama Local Base URL</span>
              <input
                value={ollamaUrl}
                onChange={(e) => setOllamaUrl(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#161616] text-[#F5F5F5]"
              />
            </label>
          </div>

          <label className="flex items-center justify-between text-xs py-1">
            <div>
              <div className="font-medium text-[#F5F5F5]">Enable Optional LLM Synthesis</div>
              <div className="text-[#A3A3A3]">Requires valid key/endpoint above; deterministic math stays exact</div>
            </div>
            <input
              type="checkbox"
              checked={llmEnabled}
              onChange={(e) => setLlmEnabled(e.target.checked)}
              className="w-4 h-4 accent-white"
            />
          </label>

          <label className="flex items-center justify-between text-xs py-1">
            <div>
              <div className="font-medium text-[#F5F5F5]">Persist to Untracked Local code/.env</div>
              <div className="text-[#A3A3A3]">Ignored by Git and excluded from code.zip packaging</div>
            </div>
            <input
              type="checkbox"
              checked={persistEnv}
              onChange={(e) => setPersistEnv(e.target.checked)}
              className="w-4 h-4 accent-white"
            />
          </label>

          <button
            onClick={saveSettings}
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FFFFFF] text-[#0A0A0A] hover:bg-[#E5E5E5] text-xs font-semibold transition"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? "Saving..." : "Save Key & Apply Settings"}
          </button>
          {notice && <div className="text-xs text-[#E5E5E5] font-medium">{notice}</div>}
        </div>

        {/* Concurrency, Budgets, Cache & Dataset Status */}
        <div className="lg:col-span-5 space-y-5">
          <div className="glass-frosted rounded-xl p-6 space-y-4">
            <h2 className="font-editorial text-xl font-bold text-[#F5F5F5]">
              Concurrency, Budgets &amp; Cache
            </h2>

            <label className="block space-y-1.5 text-xs">
              <span className="text-[#A3A3A3] font-medium">
                Maximum Worker Concurrency: <strong className="text-[#F5F5F5] tabular-nums">{concurrency}</strong>
              </span>
              <input
                type="range"
                min={1}
                max={32}
                value={concurrency}
                onChange={(e) => setConcurrency(Number(e.target.value))}
                className="w-full accent-white"
              />
            </label>

            <div className="grid grid-cols-2 gap-3 text-xs tabular-nums">
              <label className="space-y-1">
                <span className="text-[#A3A3A3] font-medium">Token Budget</span>
                <input
                  type="number"
                  value={tokenBudget}
                  onChange={(e) => setTokenBudget(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-[#161616] text-[#F5F5F5]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[#A3A3A3] font-medium">Cost Budget ($)</span>
                <input
                  type="number"
                  step="0.5"
                  value={costBudget}
                  onChange={(e) => setCostBudget(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-[#161616] text-[#F5F5F5]"
                />
              </label>
            </div>

            <label className="flex items-center justify-between text-xs py-1">
              <div>
                <div className="font-medium text-[#F5F5F5]">Content-Addressed Media &amp; Plan Cache</div>
                <div className="text-[#A3A3A3]">Reuse SHA-256 creative observations across cases</div>
              </div>
              <input
                type="checkbox"
                checked={cacheEnabled}
                onChange={(e) => setCacheEnabled(e.target.checked)}
                className="w-4 h-4 accent-white"
              />
            </label>
          </div>

          <div className="glass-frosted rounded-xl p-6 space-y-4">
            <h2 className="font-editorial text-xl font-bold text-[#F5F5F5]">Dataset &amp; Security Status</h2>
            <div className="space-y-2.5 text-xs tabular-nums">
              <div className="flex justify-between py-1.5 border-b border-white/[0.06]">
                <span className="text-[#A3A3A3]">Dataset Directory</span>
                <span className="font-medium text-[#F5F5F5] truncate max-w-[190px]">
                  {String(datasetStatus?.dataset_dir ?? "dataset/")}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-white/[0.06]">
                <span className="text-[#A3A3A3]">Indexed Assets</span>
                <span className="font-medium text-[#F5F5F5]">
                  {String(datasetStatus?.indexed_media_assets ?? 88)} media files
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-[#A3A3A3]">Secret Exposure Guard</span>
                <span className="font-medium text-[#E5E5E5] inline-flex items-center gap-1">
                  <Shield className="w-3.5 h-3.5" /> Server-side only
                </span>
              </div>
            </div>

            <button
              onClick={reloadData}
              disabled={reloading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg glass-clear hover:bg-white/10 text-[#F5F5F5] text-xs font-medium transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#FFFFFF] ${reloading ? "animate-spin" : ""}`} />
              {reloading ? "Reloading..." : "Reload Official Dataset"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

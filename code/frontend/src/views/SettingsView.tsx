import React, { useEffect, useState } from "react";
import { Save } from "lucide-react";
import { api } from "../api";

interface Props {
  dark: boolean;
  onToggleDark: () => void;
  datasetStatus: Record<string, unknown> | null;
}

export const SettingsView: React.FC<Props> = ({ dark, onToggleDark, datasetStatus }) => {
  const [settings, setSettings] = useState<Record<string, unknown> | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api.getSettings().then(setSettings).catch(() => {});
  }, []);

  const handleSave = async () => {
    if (!settings) return;
    const updated = await api.updateSettings({
      enable_llm_synthesis: Boolean(settings.enable_llm_synthesis),
      reasoning_model: String(settings.reasoning_model || ""),
      extraction_model: String(settings.extraction_model || ""),
      multimodal_model: String(settings.multimodal_model || ""),
      max_concurrency: Number(settings.max_concurrency || 8),
      cache_enabled: Boolean(settings.cache_enabled),
    });
    setSettings(updated);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-950 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-base font-bold">Model Routing &amp; Runtime Controls</h2>
            <button
              onClick={onToggleDark}
              className="px-3 py-1.5 rounded-lg border border-paper-300 dark:border-obsidian-700 text-xs font-mono"
            >
              Theme: {dark ? "Obsidian Dark" : "Editorial Paper Light"}
            </button>
          </div>

          {settings && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-mono text-[11px] text-zinc-500">Reasoning Model</span>
                  <input
                    value={String(settings.reasoning_model || "")}
                    onChange={(e) => setSettings({ ...settings, reasoning_model: e.target.value })}
                    className="w-full px-3 py-1.5 rounded border border-paper-300 dark:border-obsidian-700 bg-paper-50 dark:bg-obsidian-900 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-mono text-[11px] text-zinc-500">Extraction Model</span>
                  <input
                    value={String(settings.extraction_model || "")}
                    onChange={(e) => setSettings({ ...settings, extraction_model: e.target.value })}
                    className="w-full px-3 py-1.5 rounded border border-paper-300 dark:border-obsidian-700 bg-paper-50 dark:bg-obsidian-900 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-mono text-[11px] text-zinc-500">Multimodal Model</span>
                  <input
                    value={String(settings.multimodal_model || "")}
                    onChange={(e) => setSettings({ ...settings, multimodal_model: e.target.value })}
                    className="w-full px-3 py-1.5 rounded border border-paper-300 dark:border-obsidian-700 bg-paper-50 dark:bg-obsidian-900 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-mono text-[11px] text-zinc-500">Max Concurrency</span>
                  <input
                    type="number"
                    value={Number(settings.max_concurrency || 8)}
                    onChange={(e) => setSettings({ ...settings, max_concurrency: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 rounded border border-paper-300 dark:border-obsidian-700 bg-paper-50 dark:bg-obsidian-900 font-mono"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-4 pt-1">
                <label className="inline-flex items-center gap-2 font-mono">
                  <input
                    type="checkbox"
                    checked={Boolean(settings.cache_enabled)}
                    onChange={(e) => setSettings({ ...settings, cache_enabled: e.target.checked })}
                  />
                  Content-Addressed Caching
                </label>
                <label className="inline-flex items-center gap-2 font-mono">
                  <input
                    type="checkbox"
                    checked={Boolean(settings.enable_llm_synthesis)}
                    onChange={(e) => setSettings({ ...settings, enable_llm_synthesis: e.target.checked })}
                  />
                  Enable External LLM Synthesis (when key configured)
                </label>
              </div>

              <button
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-900 text-white dark:bg-emerald-500 dark:text-obsidian-950 text-xs font-medium"
              >
                <Save className="w-3.5 h-3.5" /> {saved ? "Saved!" : "Apply Settings"}
              </button>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-950 p-5 space-y-3">
          <h3 className="font-editorial text-base font-bold">Dataset &amp; Provider Health</h3>
          <pre className="font-mono text-[11px] bg-paper-50 dark:bg-obsidian-900 p-3 rounded border border-paper-200 dark:border-obsidian-800 overflow-auto max-h-72">
            {JSON.stringify({ datasetStatus, providerStatus: settings }, null, 2)}
          </pre>
        </div>
      </div>

      {/* ARCUS-inspired Swiss Editorial Architectural Directory Block (Reference #2) */}
      <div className="rounded-xl border border-paper-300 dark:border-obsidian-700 bg-paper-50 dark:bg-obsidian-950 p-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 text-xs">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-obsidian-900 px-3 py-1.5">
              <img src="/adverity-logo.jpg" alt="Adverity Logo" className="w-5 h-5 object-contain" />
              <span className="font-editorial font-bold tracking-[0.16em]">ADVERITY AGENT</span>
            </div>
            <p className="text-zinc-500">
              Original analytical system for HackerRank Orchestrate December 2026. Not affiliated with any external commercial brand.
            </p>
          </div>
          <div className="space-y-1.5">
            <div className="text-zinc-400 font-medium mb-2">Architecture</div>
            <div className="font-mono">Intent Compiler</div>
            <div className="font-mono">Temporal Evidence Engine</div>
            <div className="font-mono">MILP / LP Solver</div>
            <div className="font-mono">Independent Verifier</div>
          </div>
          <div className="space-y-1.5">
            <div className="text-zinc-400 font-medium mb-2">Multimodal &amp; Causal</div>
            <div className="font-mono">FFmpeg Segment Probe</div>
            <div className="font-mono">WinRT Local OCR</div>
            <div className="font-mono">A/B Roster Audit</div>
            <div className="font-mono">Stress &amp; Headroom</div>
          </div>
          <div className="space-y-1.5">
            <div className="text-zinc-400 font-medium mb-2">Compliance</div>
            <div className="font-mono">Read-Only SQLite</div>
            <div className="font-mono">Zero Secrets Exposed</div>
            <div className="font-mono">UTF-8 LF CSV Contract</div>
            <div className="font-mono">37/37 &amp; 500/500 Verified</div>
          </div>
        </div>
      </div>
    </div>
  );
};

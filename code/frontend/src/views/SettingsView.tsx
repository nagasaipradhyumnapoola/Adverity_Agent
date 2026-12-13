import React, { useEffect, useState } from "react";
import { RefreshCw, Save, Shield } from "lucide-react";
import { api } from "../api";

interface Props {
  datasetStatus: Record<string, unknown> | null;
  onDatasetChanged: () => void;
}

export const SettingsView: React.FC<Props> = ({ datasetStatus, onDatasetChanged }) => {
  const [settings, setSettings] = useState<Record<string, unknown> | null>(null);
  const [concurrency, setConcurrency] = useState<number>(8);
  const [cacheEnabled, setCacheEnabled] = useState<boolean>(true);
  const [llmEnabled, setLlmEnabled] = useState<boolean>(false);
  const [saving, setSaving] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [notice, setNotice] = useState<string>("");

  useEffect(() => {
    api.getSettings().then((s) => {
      setSettings(s);
      if (typeof s.max_concurrency === "number") setConcurrency(s.max_concurrency);
      if (typeof s.cache_enabled === "boolean") setCacheEnabled(s.cache_enabled);
      if (typeof s.enable_llm_synthesis === "boolean") setLlmEnabled(s.enable_llm_synthesis);
    });
  }, []);

  const saveSettings = async () => {
    setSaving(true);
    setNotice("");
    try {
      const updated = await api.updateSettings({
        max_concurrency: concurrency,
        cache_enabled: cacheEnabled,
        enable_llm_synthesis: llmEnabled,
      });
      setSettings(updated);
      setNotice("Runtime configuration updated.");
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
    <div className="space-y-6 max-w-4xl">
      <div>
        <p className="text-xs font-medium text-[#F9B98A]">Engine Configuration</p>
        <h1 className="font-editorial text-3xl sm:text-4xl font-bold text-[#FAF9F6]">
          Settings, Cache &amp; Provider Controls
        </h1>
        <p className="text-sm text-[#9E978D] mt-1">
          Configure deterministic runtime settings, concurrency bounds, and dataset state. Secrets are strictly
          server-side and never exposed to the browser.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="glass-frosted rounded-3xl p-6 space-y-4">
          <h2 className="font-editorial text-xl font-bold text-[#FAF9F6]">
            Execution &amp; Model Controls
          </h2>

          <label className="block space-y-1.5 text-xs">
            <span className="text-[#9E978D] font-medium">
              Maximum Worker Concurrency: <strong className="text-[#FAF9F6] tabular-nums">{concurrency}</strong>
            </span>
            <input
              type="range"
              min={1}
              max={32}
              value={concurrency}
              onChange={(e) => setConcurrency(Number(e.target.value))}
              className="w-full accent-[#F9B98A]"
            />
          </label>

          <label className="flex items-center justify-between text-xs py-2">
            <div>
              <div className="font-medium text-[#FAF9F6]">Content-Addressed Media &amp; Plan Cache</div>
              <div className="text-[#9E978D]">Reuse SHA-256 creative observations across cases</div>
            </div>
            <input
              type="checkbox"
              checked={cacheEnabled}
              onChange={(e) => setCacheEnabled(e.target.checked)}
              className="w-4 h-4 accent-[#F9B98A]"
            />
          </label>

          <label className="flex items-center justify-between text-xs py-2">
            <div>
              <div className="font-medium text-[#FAF9F6]">Optional External LLM Synthesis</div>
              <div className="text-[#9E978D]">Requires server-side API key; deterministic math always stays active</div>
            </div>
            <input
              type="checkbox"
              checked={llmEnabled}
              onChange={(e) => setLlmEnabled(e.target.checked)}
              className="w-4 h-4 accent-[#F9B98A]"
            />
          </label>

          <button
            onClick={saveSettings}
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#F9B98A] text-[#141414] hover:bg-[#FDDCBF] text-xs font-semibold transition"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? "Saving..." : "Apply Runtime Settings"}
          </button>
          {notice && <div className="text-xs text-[#63A38E] font-medium">{notice}</div>}
        </div>

        <div className="glass-frosted rounded-3xl p-6 space-y-4">
          <h2 className="font-editorial text-xl font-bold text-[#FAF9F6]">Provider &amp; Dataset Status</h2>
          <div className="space-y-2.5 text-xs tabular-nums">
            <div className="flex justify-between py-1.5 border-b border-white/[0.06]">
              <span className="text-[#9E978D]">Active Mode</span>
              <span className="font-semibold text-[#FAF9F6]">
                {String(settings?.active_mode ?? "local/deterministic-engine")}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-white/[0.06]">
              <span className="text-[#9E978D]">Dataset Directory</span>
              <span className="font-medium text-[#FAF9F6] truncate max-w-[210px]">
                {String(datasetStatus?.dataset_dir ?? "dataset/")}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-white/[0.06]">
              <span className="text-[#9E978D]">Indexed Assets</span>
              <span className="font-medium text-[#FAF9F6]">
                {String(datasetStatus?.indexed_media_assets ?? 88)} media files
              </span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-[#9E978D]">Credentials Isolation</span>
              <span className="font-medium text-[#63A38E] inline-flex items-center gap-1">
                <Shield className="w-3.5 h-3.5" /> Server-side only
              </span>
            </div>
          </div>

          <button
            onClick={reloadData}
            disabled={reloading}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full glass-clear hover:bg-white/10 text-[#FAF9F6] text-xs font-medium transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#F9B98A] ${reloading ? "animate-spin" : ""}`} />
            {reloading ? "Reloading..." : "Reload Official Dataset"}
          </button>
        </div>
      </div>
    </div>
  );
};

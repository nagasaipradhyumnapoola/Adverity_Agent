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
        <h1 className="font-editorial text-3xl sm:text-4xl font-bold text-[#F5F5F5]">
          Settings, Cache &amp; Provider Controls
        </h1>
        <p className="text-sm text-[#A3A3A3] mt-1">
          Configure deterministic runtime settings, concurrency bounds, and dataset state. Secrets are strictly
          server-side and never exposed to the browser.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="glass-frosted rounded-xl p-6 space-y-4">
          <h2 className="font-editorial text-xl font-bold text-[#F5F5F5]">
            Execution &amp; Model Controls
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

          <label className="flex items-center justify-between text-xs py-2">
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

          <label className="flex items-center justify-between text-xs py-2">
            <div>
              <div className="font-medium text-[#F5F5F5]">Optional External LLM Synthesis</div>
              <div className="text-[#A3A3A3]">Requires server-side API key; deterministic math always stays active</div>
            </div>
            <input
              type="checkbox"
              checked={llmEnabled}
              onChange={(e) => setLlmEnabled(e.target.checked)}
              className="w-4 h-4 accent-white"
            />
          </label>

          <button
            onClick={saveSettings}
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FFFFFF] text-[#0A0A0A] hover:bg-[#E5E5E5] text-xs font-semibold transition"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? "Saving..." : "Apply Runtime Settings"}
          </button>
          {notice && <div className="text-xs text-[#E5E5E5] font-medium">{notice}</div>}
        </div>

        <div className="glass-frosted rounded-xl p-6 space-y-4">
          <h2 className="font-editorial text-xl font-bold text-[#F5F5F5]">Provider &amp; Dataset Status</h2>
          <div className="space-y-2.5 text-xs tabular-nums">
            <div className="flex justify-between py-1.5 border-b border-white/[0.06]">
              <span className="text-[#A3A3A3]">Active Mode</span>
              <span className="font-semibold text-[#F5F5F5]">
                {String(settings?.active_mode ?? "local/deterministic-engine")}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-white/[0.06]">
              <span className="text-[#A3A3A3]">Dataset Directory</span>
              <span className="font-medium text-[#F5F5F5] truncate max-w-[210px]">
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
              <span className="text-[#A3A3A3]">Credentials Isolation</span>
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
  );
};

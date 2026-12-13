import React, { useEffect, useRef, useState } from "react";
import { Film, Image as ImageIcon, Play, Sparkles } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api";
import { DecisionPlan } from "../types";

interface Props {
  plan: DecisionPlan | null;
}

export const CreativeView: React.FC<Props> = ({ plan }) => {
  const uniqueAds = Array.from(new Set(plan?.candidates.map((c) => c.ad_variant_id) ?? []));
  const [selectedAd, setSelectedAd] = useState<string>(uniqueAds[0] || "ad_13");
  const [analysis, setAnalysis] = useState<Record<string, unknown> | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (uniqueAds.length > 0 && !uniqueAds.includes(selectedAd)) {
      setSelectedAd(uniqueAds[0]);
    }
  }, [plan?.case_id]);

  useEffect(() => {
    if (!selectedAd) return;
    const cand = plan?.candidates.find((c) => c.ad_variant_id === selectedAd);
    api.analyzeCreative(selectedAd, cand?.delivery_id ?? undefined).then(setAnalysis).catch(() => {});
  }, [selectedAd, plan?.case_id]);

  const obs = (analysis?.observation as Record<string, unknown>) || {};
  const ad = (analysis?.ad as Record<string, unknown>) || {};
  const vsegs = (analysis?.video_segments as Array<Record<string, unknown>>) || [];
  const kind = String(obs.kind || "text_only");
  const mediaPaths = (obs.media_paths as string[]) || (obs.media_path ? [String(obs.media_path)] : []);

  const seekToMs = (ms: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = ms / 1000;
      videoRef.current.play().catch(() => {});
    }
  };

  const segChartData = vsegs.map((s) => ({
    window: `${(Number(s.segment_start_ms) / 1000).toFixed(1)}–${(Number(s.segment_end_ms) / 1000).toFixed(1)}s`,
    ctaPer100: Number(((Number(s.cta_clicks) / Math.max(1, Number(s.playbacks_at_start))) * 100).toFixed(2)),
    clicks: Number(s.cta_clicks),
    starts: Number(s.playbacks_at_start),
  }));

  const candForAd = plan?.candidates.filter((c) => c.ad_variant_id === selectedAd) || [];

  return (
    <div className="space-y-5">
      {/* Variant Selector Strip */}
      <div className="rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-950 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-editorial text-base font-bold">Multimodal Creative Studio</h2>
          <p className="text-xs text-zinc-500">
            Actual creative inspection (copy, CTA, Pillow pixel stats, WinRT OCR, and FFmpeg video segments).
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {uniqueAds.map((aid) => (
            <button
              key={aid}
              onClick={() => setSelectedAd(aid)}
              className={`px-3 py-1 rounded-full font-mono text-xs border transition ${
                selectedAd === aid
                  ? "bg-zinc-900 text-white dark:bg-emerald-500 dark:text-obsidian-950 border-transparent"
                  : "border-paper-300 dark:border-obsidian-700 hover:border-emerald-500"
              }`}
            >
              {aid}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Media Player / Image Preview */}
        <div className="lg:col-span-6 rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-950 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs font-semibold flex items-center gap-1.5">
              {kind === "video" ? <Film className="w-4 h-4 text-emerald-600" /> : <ImageIcon className="w-4 h-4 text-blue-600" />}
              {selectedAd} • {kind.toUpperCase()}
            </span>
            <span className="font-mono text-[11px] text-zinc-500">CTA: {String(ad.cta || "None")}</span>
          </div>

          {kind === "video" && mediaPaths[0] ? (
            <video
              ref={videoRef}
              key={mediaPaths[0]}
              src={`/${mediaPaths[0]}`}
              controls
              className="w-full max-h-80 rounded-lg bg-black border border-paper-300 dark:border-obsidian-700"
            />
          ) : (kind === "image" || kind === "gallery") && mediaPaths.length > 0 ? (
            <div className="grid grid-cols-2 gap-2">
              {mediaPaths.slice(0, 4).map((mp) => (
                <img
                  key={mp}
                  src={`/${mp}`}
                  alt={selectedAd}
                  className="w-full max-h-64 object-contain rounded-lg bg-paper-50 dark:bg-obsidian-900 border border-paper-200 dark:border-obsidian-800"
                />
              ))}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-paper-300 dark:border-obsidian-700 p-8 text-center text-xs text-zinc-500">
              Caption-only ad (no attached image or video).
            </div>
          )}

          {/* Timestamped Video Segment Navigation Pills */}
          {vsegs.length > 0 && (
            <div className="space-y-1.5">
              <div className="font-mono text-[11px] text-zinc-500">Click a segment to seek video player:</div>
              <div className="flex flex-wrap gap-1.5">
                {vsegs.map((s) => (
                  <button
                    key={String(s.segment_report_id)}
                    onClick={() => seekToMs(Number(s.segment_start_ms))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-paper-300 dark:border-obsidian-700 bg-paper-50 dark:bg-obsidian-900 hover:border-emerald-500 font-mono text-[11px]"
                  >
                    <Play className="w-3 h-3 text-emerald-500" />
                    {(Number(s.segment_start_ms) / 1000).toFixed(1)}s–{(Number(s.segment_end_ms) / 1000).toFixed(1)}s
                    <span className="text-zinc-500">({String(s.cta_clicks)} CTA)</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Extracted Copy & OCR */}
          <div className="space-y-2 pt-2 border-t border-paper-200 dark:border-obsidian-800 text-xs">
            <div>
              <span className="font-mono text-[10.5px] uppercase text-zinc-500">Ad Copy:</span>
              <p className="mt-0.5 text-zinc-800 dark:text-zinc-200 bg-paper-50 dark:bg-obsidian-900 p-2.5 rounded border border-paper-200 dark:border-obsidian-800">
                {String(ad.ad_copy || "(none)")}
              </p>
            </div>
            <div>
              <span className="font-mono text-[10.5px] uppercase text-zinc-500">Observed WinRT OCR Text:</span>
              <p className="mt-0.5 font-mono text-[11px] text-zinc-600 dark:text-zinc-400 bg-paper-50 dark:bg-obsidian-900 p-2.5 rounded border border-paper-200 dark:border-obsidian-800">
                {String(obs.ocr_text || "(no text detected in visual frames)")}
              </p>
            </div>
          </div>
        </div>

        {/* Segment Chart, Clearance & Recommendations */}
        <div className="lg:col-span-6 space-y-4">
          {segChartData.length > 0 && (
            <div className="rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-950 p-4">
              <h3 className="font-editorial text-sm font-bold mb-2">
                Video Segment CTA Rate (Clicks per 100 Playbacks)
              </h3>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={segChartData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="window" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Bar dataKey="ctaPer100" name="CTA / 100 starts" fill="#10B981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Clearance & Recommendations */}
          <div className="rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-950 p-4 space-y-3">
            <h3 className="font-editorial text-sm font-bold">Placement Clearances ({selectedAd})</h3>
            {candForAd.map((c) => (
              <div
                key={c.scope_id}
                className={`rounded-lg border p-2.5 text-xs ${
                  c.creative_cleared
                    ? "border-emerald-500/30 bg-emerald-500/8"
                    : "border-red-500/30 bg-red-500/8"
                }`}
              >
                <div className="font-mono font-semibold">
                  {c.scope_id} ({c.region || c.country}) — {c.creative_cleared ? "CLEARED" : "BLOCKED"}
                </div>
                <div className="text-zinc-600 dark:text-zinc-300 mt-0.5">
                  {c.creative_clearance_reason || "No special creative restriction."}
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-950 p-4 space-y-2.5">
            <h3 className="font-editorial text-sm font-bold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500" />
              Evidence-Linked Creative Recommendations
            </h3>
            {plan && plan.creative_recommendations.length > 0 ? (
              plan.creative_recommendations.map((rec, i) => (
                <div key={i} className="rounded-lg border border-paper-200 dark:border-obsidian-800 p-3 text-xs space-y-1">
                  <div className="flex justify-between font-mono text-[11px]">
                    <span className="font-bold">
                      {rec.ad_variant_id ?? "New Creative Brief"} • {rec.element}
                    </span>
                    {rec.reference && <span className="text-emerald-600">{rec.reference}</span>}
                  </div>
                  <p className="font-medium text-zinc-800 dark:text-zinc-200">{rec.proposed_change}</p>
                  {rec.reason && <p className="text-zinc-500">{rec.reason}</p>}
                </div>
              ))
            ) : (
              <p className="text-xs text-zinc-500">No creative edit requested for {plan?.case_id}.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

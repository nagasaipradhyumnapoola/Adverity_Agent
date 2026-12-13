import React, { useEffect, useRef, useState } from "react";
import { Film, Image as ImageIcon, Layers, Play } from "lucide-react";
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
  }));

  const candForAd = plan?.candidates.filter((c) => c.ad_variant_id === selectedAd) || [];

  return (
    <div className="space-y-5">
      <div className="glass-frosted rounded-3xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-editorial text-xl font-bold text-[#FAF9F6]">Multimodal Creative Studio</h2>
          <p className="text-xs text-[#9E978D]">
            Actual media inspection: ad copy, CTA, Pillow pixel telemetry, WinRT OCR, and FFmpeg video segments.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {uniqueAds.map((aid) => (
            <button
              key={aid}
              onClick={() => setSelectedAd(aid)}
              className={`px-3.5 py-1.5 rounded-full text-xs transition ${
                selectedAd === aid
                  ? "bg-[#F9B98A] text-[#141414] font-semibold"
                  : "bg-white/[0.06] text-[#9E978D] hover:text-[#FAF9F6]"
              }`}
            >
              {aid}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 glass-frosted rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold flex items-center gap-1.5 text-[#FAF9F6]">
              {kind === "video" ? (
                <Film className="w-4 h-4 text-[#F9B98A]" />
              ) : (
                <ImageIcon className="w-4 h-4 text-[#63A38E]" />
              )}
              {selectedAd} · {kind.toUpperCase()}
            </span>
            <span className="text-[11px] text-[#9E978D]">CTA: {String(ad.cta || "None")}</span>
          </div>

          {kind === "video" && mediaPaths[0] ? (
            <video
              ref={videoRef}
              key={mediaPaths[0]}
              src={`/${mediaPaths[0]}`}
              controls
              className="w-full max-h-80 rounded-2xl bg-black"
            />
          ) : (kind === "image" || kind === "gallery") && mediaPaths.length > 0 ? (
            <div className="grid grid-cols-2 gap-2.5">
              {mediaPaths.slice(0, 4).map((mp) => (
                <img
                  key={mp}
                  src={`/${mp}`}
                  alt={selectedAd}
                  className="w-full max-h-64 object-contain rounded-2xl bg-black/40"
                />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl bg-white/[0.04] p-8 text-center text-xs text-[#9E978D]">
              Caption-only variant (no attached image or video).
            </div>
          )}

          {vsegs.length > 0 && (
            <div className="space-y-2 tabular-nums">
              <div className="text-[11px] text-[#9E978D]">Jump to playback segment:</div>
              <div className="flex flex-wrap gap-1.5">
                {vsegs.map((s) => (
                  <button
                    key={String(s.segment_report_id)}
                    onClick={() => seekToMs(Number(s.segment_start_ms))}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full glass-clear hover:bg-[#F9B98A]/20 text-[11px] transition"
                  >
                    <Play className="w-3 h-3 text-[#F9B98A]" />
                    {(Number(s.segment_start_ms) / 1000).toFixed(1)}s–{(Number(s.segment_end_ms) / 1000).toFixed(1)}s
                    <span className="text-[#9E978D]">({String(s.cta_clicks)} CTA)</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2.5 pt-2 border-t border-white/[0.06] text-xs">
            <div>
              <span className="text-[11px] text-[#9E978D]">Ad Copy</span>
              <p className="mt-1 text-[#FAF9F6] bg-white/[0.04] p-3 rounded-2xl">{String(ad.ad_copy || "(none)")}</p>
            </div>
            <div>
              <span className="text-[11px] text-[#9E978D]">Observed WinRT OCR Text</span>
              <p className="mt-1 text-[11px] text-[#9E978D] bg-white/[0.04] p-3 rounded-2xl">
                {String(obs.ocr_text || "(no text detected in visual frames)")}
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 space-y-5">
          {segChartData.length > 0 && (
            <div className="glass-frosted rounded-3xl p-5">
              <h3 className="font-editorial text-lg font-bold mb-2 text-[#FAF9F6]">
                Video Segment CTA Rate (per 100 Starts)
              </h3>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={segChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(250,249,246,0.08)" vertical={false} />
                    <XAxis dataKey="window" tick={{ fontSize: 10, fill: "#9E978D" }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 10, fill: "#9E978D" }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        background: "#1C1B19",
                        border: "1px solid rgba(250,249,246,0.12)",
                        borderRadius: "12px",
                        fontSize: "12px",
                        color: "#FAF9F6",
                      }}
                    />
                    <Bar dataKey="ctaPer100" name="CTA / 100 starts" fill="#F9B98A" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          <div className="glass-frosted rounded-3xl p-5 space-y-2.5">
            <h3 className="font-editorial text-lg font-bold text-[#FAF9F6]">
              Placement Clearances ({selectedAd})
            </h3>
            {candForAd.map((c) => (
              <div
                key={c.scope_id}
                className={`rounded-2xl p-3 text-xs ${
                  c.creative_cleared ? "bg-[#63A38E]/12" : "bg-[#E06C5A]/15"
                }`}
              >
                <div className="font-semibold text-[#FAF9F6]">
                  {c.scope_id} ({c.region || c.country}) — {c.creative_cleared ? "CLEARED" : "BLOCKED"}
                </div>
                <div className="text-[#9E978D] mt-0.5">
                  {c.creative_clearance_reason || "No special creative restriction."}
                </div>
              </div>
            ))}
          </div>

          <div className="glass-frosted rounded-3xl p-5 space-y-3">
            <h3 className="font-editorial text-lg font-bold flex items-center gap-2 text-[#FAF9F6]">
              <Layers className="w-4 h-4 text-[#F9B98A]" />
              Evidence-Linked Recommendations
            </h3>
            {plan && plan.creative_recommendations.length > 0 ? (
              plan.creative_recommendations.map((rec, i) => (
                <div key={i} className="rounded-2xl bg-white/[0.04] p-3.5 text-xs space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="font-semibold text-[#FAF9F6]">
                      {rec.ad_variant_id ?? "New Creative Brief"} · {rec.element}
                    </span>
                    {rec.reference && <span className="text-[#F9B98A]">{rec.reference}</span>}
                  </div>
                  <p className="font-medium text-[#FAF9F6]">{rec.proposed_change}</p>
                  {rec.reason && <p className="text-[#9E978D]">{rec.reason}</p>}
                </div>
              ))
            ) : (
              <p className="text-xs text-[#9E978D]">No creative edit requested for {plan?.case_id}.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

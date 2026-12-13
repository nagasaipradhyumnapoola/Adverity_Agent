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
  const [selectedAd, setSelectedAd] = useState<string>(uniqueAds[0] || "");
  const [analysis, setAnalysis] = useState<Record<string, unknown> | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (uniqueAds.length > 0 && !uniqueAds.includes(selectedAd)) {
      setSelectedAd(uniqueAds[0]);
    }
  }, [plan?.case_id]);

  useEffect(() => {
    if (!selectedAd || !plan) return;
    const cand = plan.candidates.find((c) => c.ad_variant_id === selectedAd);
    if (!cand) return;
    let cancelled = false;
    setAnalysis(null);
    api.analyzeCreative(selectedAd, cand.delivery_id ?? undefined, plan.as_of)
      .then((data) => { if (!cancelled) setAnalysis(data); })
      .catch(() => { if (!cancelled) setAnalysis(null); });
    return () => { cancelled = true; };
  }, [selectedAd, plan]);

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
      <div className="glass-frosted rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-editorial text-xl font-bold text-[#F5F5F5]">Multimodal Creative Studio</h2>
          <p className="text-xs text-[#A3A3A3]">
            Actual media inspection: ad copy, CTA, Pillow pixel telemetry, WinRT OCR, and FFmpeg video segments.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {uniqueAds.map((aid) => (
            <button
              key={aid}
              onClick={() => setSelectedAd(aid)}
              className={`px-3.5 py-1.5 rounded-lg text-xs transition ${
                selectedAd === aid
                  ? "bg-[#FFFFFF] text-[#0A0A0A] font-semibold"
                  : "bg-white/[0.06] text-[#A3A3A3] hover:text-[#F5F5F5]"
              }`}
            >
              {aid}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 glass-frosted rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold flex items-center gap-1.5 text-[#F5F5F5]">
              {kind === "video" ? (
                <Film className="w-4 h-4 text-[#FFFFFF]" />
              ) : (
                <ImageIcon className="w-4 h-4 text-[#E5E5E5]" />
              )}
              {selectedAd} · {kind.toUpperCase()}
            </span>
            <span className="text-[11px] text-[#A3A3A3]">CTA: {String(ad.cta || "None")}</span>
          </div>

          {kind === "video" && mediaPaths[0] ? (
            <video
              ref={videoRef}
              key={mediaPaths[0]}
              src={`/${mediaPaths[0]}`}
              controls
              className="w-full max-h-80 rounded-lg bg-black"
            />
          ) : (kind === "image" || kind === "gallery") && mediaPaths.length > 0 ? (
            <div className="grid grid-cols-2 gap-2.5">
              {mediaPaths.slice(0, 4).map((mp) => (
                <img
                  key={mp}
                  src={`/${mp}`}
                  alt={selectedAd}
                  className="w-full max-h-64 object-contain rounded-lg bg-black/40"
                />
              ))}
            </div>
          ) : (
            <div className="rounded-lg bg-white/[0.04] p-8 text-center text-xs text-[#A3A3A3]">
              Caption-only variant (no attached image or video).
            </div>
          )}

          {vsegs.length > 0 && (
            <div className="space-y-2 tabular-nums">
              <div className="text-[11px] text-[#A3A3A3]">Jump to playback segment:</div>
              <div className="flex flex-wrap gap-1.5">
                {vsegs.map((s) => (
                  <button
                    key={String(s.segment_report_id)}
                    onClick={() => seekToMs(Number(s.segment_start_ms))}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg glass-clear hover:bg-[#FFFFFF]/20 text-[11px] transition"
                  >
                    <Play className="w-3 h-3 text-[#FFFFFF]" />
                    {(Number(s.segment_start_ms) / 1000).toFixed(1)}s–{(Number(s.segment_end_ms) / 1000).toFixed(1)}s
                    <span className="text-[#A3A3A3]">({String(s.cta_clicks)} CTA)</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2.5 pt-2 border-t border-white/[0.06] text-xs">
            <div>
              <span className="text-[11px] text-[#A3A3A3]">Ad Copy</span>
              <p className="mt-1 text-[#F5F5F5] bg-white/[0.04] p-3 rounded-lg">{String(ad.ad_copy || "(none)")}</p>
            </div>
            <div>
              <span className="text-[11px] text-[#A3A3A3]">Observed WinRT OCR Text</span>
              <p className="mt-1 text-[11px] text-[#A3A3A3] bg-white/[0.04] p-3 rounded-lg">
                {String(obs.ocr_text || "(no text detected in visual frames)")}
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 space-y-5">
          {segChartData.length > 0 && (
            <div className="glass-frosted rounded-xl p-5">
              <h3 className="font-editorial text-lg font-bold mb-2 text-[#F5F5F5]">
                Video Segment CTA Rate (per 100 Starts)
              </h3>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={segChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(245,245,245,0.08)" vertical={false} />
                    <XAxis dataKey="window" tick={{ fontSize: 10, fill: "#A3A3A3" }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 10, fill: "#A3A3A3" }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        background: "#161616",
                        border: "1px solid rgba(245,245,245,0.12)",
                        borderRadius: "12px",
                        fontSize: "12px",
                        color: "#F5F5F5",
                      }}
                    />
                    <Bar dataKey="ctaPer100" name="CTA / 100 starts" fill="#FFFFFF" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          <div className="glass-frosted rounded-xl p-5 space-y-2.5">
            <h3 className="font-editorial text-lg font-bold text-[#F5F5F5]">
              Placement Clearances ({selectedAd})
            </h3>
            {candForAd.map((c) => (
              <div
                key={c.scope_id}
                className={`rounded-lg p-3 text-xs ${
                  c.creative_cleared ? "bg-[#E5E5E5]/12" : "bg-[#737373]/15"
                }`}
              >
                <div className="font-semibold text-[#F5F5F5]">
                  {c.scope_id} ({c.region || c.country}) — {c.creative_cleared ? "CLEARED" : "BLOCKED"}
                </div>
                <div className="text-[#A3A3A3] mt-0.5">
                  {c.creative_clearance_reason || "No special creative restriction."}
                </div>
              </div>
            ))}
          </div>

          <div className="glass-frosted rounded-xl p-5 space-y-3">
            <h3 className="font-editorial text-lg font-bold flex items-center gap-2 text-[#F5F5F5]">
              <Layers className="w-4 h-4 text-[#FFFFFF]" />
              Evidence-Linked Recommendations
            </h3>
            {plan && plan.creative_recommendations.length > 0 ? (
              plan.creative_recommendations.map((rec, i) => (
                <div key={i} className="rounded-lg bg-white/[0.04] p-3.5 text-xs space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="font-semibold text-[#F5F5F5]">
                      {rec.ad_variant_id ?? "New Creative Brief"} · {rec.element}
                    </span>
                    {rec.reference && <span className="text-[#FFFFFF]">{rec.reference}</span>}
                  </div>
                  <p className="font-medium text-[#F5F5F5]">{rec.proposed_change}</p>
                  {rec.reason && <p className="text-[#A3A3A3]">{rec.reason}</p>}
                </div>
              ))
            ) : (
              <p className="text-xs text-[#A3A3A3]">No creative edit requested for {plan?.case_id}.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

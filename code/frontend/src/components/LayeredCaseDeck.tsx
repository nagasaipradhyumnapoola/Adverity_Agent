import React, { useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, ShieldAlert, Sparkles } from "lucide-react";

interface DeckCard {
  caseId: string;
  tag: string;
  title: string;
  insight: string;
  metric: string;
  accent: string;
}

const SHOWCASE_CARDS: DeckCard[] = [
  {
    caseId: "case_01",
    tag: "TEMPORAL & VIDEO",
    title: "Starbucks • Seattle vs Boston",
    insight: "Boston video fails 10% uninstall ceiling (12%). Seattle text uninstall report settles Jun 8—after cutoff.",
    metric: "$165 funded • 00:03–00:04 test",
    accent: "from-emerald-500/15 to-teal-500/5 border-emerald-500/30",
  },
  {
    caseId: "case_16",
    tag: "RESIDUAL SCOPE CAP",
    title: "Red Bull • London & Midlands",
    insight: "ad_69 hits $30 stock cap inside $75 London scope; solver routes remaining $45 to ad_70.",
    metric: "$164 funded • 3 allocations",
    accent: "from-blue-500/15 to-indigo-500/5 border-blue-500/30",
  },
  {
    caseId: "case_12",
    tag: "NET CONTRIBUTION",
    title: "Barnes & Noble • Playset Cutoff",
    insight: "Midwest yields $5.39 net/dollar vs Northeast $4.70/dollar—books Midwest cap first.",
    metric: "$125 funded • $26 unit margin",
    accent: "from-amber-500/15 to-orange-500/5 border-amber-500/30",
  },
  {
    caseId: "case_32",
    tag: "CONFOUNDED A/B TEST",
    title: "CHAGEE • Tiramisu Tea",
    insight: "Test varied cup count AND flavor simultaneously—attributes lift to full variant, proposes isolated cup test.",
    metric: "$40 funded • 2% cancel",
    accent: "from-purple-500/15 to-pink-500/5 border-purple-500/30",
  },
  {
    caseId: "case_268",
    tag: "VIDEO SEGMENT CLEARANCE",
    title: "GitHub Copilot • Played Window",
    insight: "Same video asset; FFmpeg + OCR verifies 2.7–6.2s setup dialog vs 8.7–11.6s Highlights draft.",
    metric: "Exact window verification",
    accent: "from-emerald-500/15 to-cyan-500/5 border-emerald-500/30",
  },
];

export const LayeredCaseDeck: React.FC<{ onSelectCase: (caseId: string) => void }> = ({ onSelectCase }) => {
  const [active, setActive] = useState(2);

  return (
    <div className="rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 p-5">
      <div className="flex items-center justify-between mb-4">
        <div>
          <span className="font-condensed uppercase tracking-widest text-xs text-zinc-500 dark:text-zinc-400">
            Investigative Archetype Deck
          </span>
          <h3 className="font-editorial text-base font-bold mt-0.5">
            Why Ranking by CTR or Raw CPO Fails
          </h3>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setActive((prev) => (prev - 1 + SHOWCASE_CARDS.length) % SHOWCASE_CARDS.length)}
            className="p-1.5 rounded-lg border border-paper-300 dark:border-obsidian-700 hover:bg-paper-100 dark:hover:bg-obsidian-800"
            aria-label="Previous archetype"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => setActive((prev) => (prev + 1) % SHOWCASE_CARDS.length)}
            className="p-1.5 rounded-lg border border-paper-300 dark:border-obsidian-700 hover:bg-paper-100 dark:hover:bg-obsidian-800"
            aria-label="Next archetype"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Layered card carousel inspired by Reference #3 */}
      <div className="relative h-56 flex items-center justify-center overflow-hidden">
        {SHOWCASE_CARDS.map((card, idx) => {
          const offset = idx - active;
          const abs = Math.abs(offset);
          if (abs > 2) return null;
          const translateX = offset * 155;
          const scale = idx === active ? 1 : 1 - abs * 0.1;
          const rotate = offset * 3.5;
          const zIndex = 20 - abs * 5;
          const opacity = idx === active ? 1 : 0.72 - abs * 0.15;

          return (
            <div
              key={card.caseId}
              onClick={() => (idx === active ? onSelectCase(card.caseId) : setActive(idx))}
              style={{
                transform: `translateX(${translateX}px) scale(${scale}) rotate(${rotate}deg)`,
                zIndex,
                opacity,
              }}
              className={`absolute w-72 sm:w-80 rounded-xl border bg-gradient-to-br ${card.accent} bg-white dark:bg-obsidian-850 p-4 shadow-lg cursor-pointer transition-all duration-300`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-zinc-900/10 dark:bg-white/10 font-semibold">
                  {card.tag}
                </span>
                <span className="font-mono text-[11px] text-zinc-500">{card.caseId}</span>
              </div>
              <h4 className="font-editorial text-sm font-bold mb-1.5">{card.title}</h4>
              <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed mb-3">{card.insight}</p>
              <div className="flex items-center justify-between pt-2 border-t border-black/10 dark:border-white/10">
                <span className="font-mono text-[10.5px] font-medium flex items-center gap-1">
                  {idx === active ? <Sparkles className="w-3 h-3 text-emerald-500" /> : <ShieldAlert className="w-3 h-3 text-zinc-400" />}
                  {card.metric}
                </span>
                {idx === active && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    Investigate <ArrowRight className="w-3 h-3" />
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Minimal vertical tick indicator (Reference #3) */}
      <div className="flex items-center justify-center gap-2 mt-2">
        {SHOWCASE_CARDS.map((c, idx) => (
          <button
            key={c.caseId}
            onClick={() => setActive(idx)}
            className={`transition-all rounded-full ${
              idx === active ? "w-0.5 h-5 bg-zinc-900 dark:bg-white" : "w-0.5 h-2.5 bg-zinc-300 dark:bg-zinc-700"
            }`}
            aria-label={`Select ${c.caseId}`}
          />
        ))}
      </div>
    </div>
  );
};

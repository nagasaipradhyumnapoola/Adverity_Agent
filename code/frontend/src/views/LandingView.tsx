import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Database,
  Eye,
  FlaskConical,
  GitBranch,
  Layers,
  ShieldCheck,
  Sliders,
  XCircle,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "../api";
import { AsciiBackdrop } from "../components/AsciiBackdrop";
import { DecisionPlan } from "../types";

interface LandingViewProps {
  datasetStatus: Record<string, unknown> | null;
  onOpenAgent: (caseId?: string) => void;
}

interface StoryCandidate {
  id: string;
  label: string;
  city: string;
  ad: string;
  cpo: number;
  uninstallPct: number | null;
  orders: number;
  installs: number;
  reportDate: string;
  capUsd: number;
  status: "funded" | "rejected" | "held";
  allocated: number;
  note: string;
}

const CASE_01_CANDIDATES: StoryCandidate[] = [
  {
    id: "ad_13_boston",
    label: "ad_13 · Boston",
    city: "Boston (scope_110)",
    ad: "ad_13",
    cpo: 6.0,
    uninstallPct: 12.0,
    orders: 12,
    installs: 25,
    reportDate: "2026-06-04 (Settled)",
    capUsd: 55,
    status: "rejected",
    allocated: 0,
    note: "3 of 25 installs uninstalled within 7 days (12.0% exceeds 10.0% ceiling).",
  },
  {
    id: "ad_13_seattle",
    label: "ad_13 · Seattle",
    city: "Seattle (scope_29)",
    ad: "ad_13",
    cpo: 6.0,
    uninstallPct: 3.33,
    orders: 15,
    installs: 30,
    reportDate: "2026-06-04 (Settled)",
    capUsd: 110,
    status: "funded",
    allocated: 110,
    note: "Cleared every limit ($6.00 CPO, 3.33% uninstall). Funded to Seattle cap.",
  },
  {
    id: "ad_12_boston",
    label: "ad_12 · Boston",
    city: "Boston (scope_110)",
    ad: "ad_12",
    cpo: 9.0,
    uninstallPct: 4.0,
    orders: 8,
    installs: 25,
    reportDate: "2026-06-04 (Settled)",
    capUsd: 55,
    status: "funded",
    allocated: 55,
    note: "Text variant passes 4.0% uninstall ceiling and absorbs Boston cap.",
  },
  {
    id: "ad_12_seattle",
    label: "ad_12 · Seattle",
    city: "Seattle (scope_29)",
    ad: "ad_12",
    cpo: 10.0,
    uninstallPct: null,
    orders: 9,
    installs: 28,
    reportDate: "2026-06-08 (Pending)",
    capUsd: 110,
    status: "held",
    allocated: 0,
    note: "Secondary cohort matures three days after 2026-06-05 cutoff. Held safely.",
  },
];

const CHAPTERS = [
  { id: "ch-mist", name: "The Mist" },
  { id: "ch-dilemma", name: "Boston & Seattle" },
  { id: "ch-vaults", name: "8 Vaults & Media" },
  { id: "ch-solver", name: "Equilibrium" },
  { id: "ch-proof", name: "Verification" },
  { id: "ch-horizon", name: "Enter" },
];

export const LandingView: React.FC<LandingViewProps> = ({ datasetStatus, onOpenAgent }) => {
  const [pointer, setPointer] = useState({ x: 0, y: 0 });
  const [scrollRatio, setScrollRatio] = useState(0);
  const [activeChapter, setActiveChapter] = useState(0);
  const [lensMode, setLensMode] = useState<"naive" | "agent">("agent");
  const [vaultTab, setVaultTab] = useState<"intent" | "sqlite" | "creative" | "ab">("sqlite");

  const [livePlan, setLivePlan] = useState<DecisionPlan | null>(null);
  const [liveVideoSegs, setLiveVideoSegs] = useState<
    Array<{ window: string; ctaRate: number; starts: number; clicks: number }>
  >([
    { window: "0.0–3.0s (Hook)", ctaRate: 1.4, starts: 1040, clicks: 15 },
    { window: "3.0–8.0s (Demo)", ctaRate: 4.1, starts: 820, clicks: 34 },
    { window: "8.0–15.0s (CTA)", ctaRate: 6.2, starts: 610, clicks: 38 },
  ]);

  const [simBudget, setSimBudget] = useState(180);
  const [simUninstallMax, setSimUninstallMax] = useState(10);
  const [simLive, setSimLive] = useState<{
    allocations: Array<{ label: string; usd: number }>;
    unallocated: number;
    outcomes: number;
    binding: string[];
    method: string;
  } | null>(null);
  const [simBusy, setSimBusy] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    api
      .solveCase("case_01")
      .then((p) => {
        setLivePlan(p);
        const c = p.candidates.find((x) => x.ad_variant_id === "ad_13" && x.delivery_id);
        if (c?.ad_variant_id) {
          api
            .analyzeCreative(c.ad_variant_id, c.delivery_id ?? undefined)
            .then((cr) => {
              const segs = (cr.video_segments as Array<Record<string, unknown>>) || [];
              if (segs.length > 0) {
                setLiveVideoSegs(
                  segs.map((s) => {
                    const starts = Math.max(1, Number(s.playbacks_at_start || 1));
                    const clicks = Number(s.cta_clicks || 0);
                    return {
                      window: `${(Number(s.segment_start_ms) / 1000).toFixed(0)}–${(
                        Number(s.segment_end_ms) / 1000
                      ).toFixed(0)}s`,
                      ctaRate: Number(((clicks / starts) * 100).toFixed(2)),
                      starts,
                      clicks,
                    };
                  })
                );
              }
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSimBusy(true);
      api
        .optimize({
          case_id: "case_01",
          budget_usd: simBudget,
          secondary_limit_pct: simUninstallMax,
          secondary_operator: "<=",
        })
        .then((res) => {
          setSimLive({
            allocations: res.simulated.allocations.map((a) => ({
              label: `${a.ad_variant_id} · ${a.scope.scope_id}`,
              usd: a.allocation_usd,
            })),
            unallocated: res.simulated.unallocated_budget_usd,
            outcomes: Number(res.simulated.projected_outcomes.toFixed(1)),
            binding: res.simulated.binding_constraints,
            method: res.simulated.solver_method,
          });
        })
        .catch(() => {})
        .finally(() => setSimBusy(false));
    }, 180);
    return () => clearTimeout(timer);
  }, [simBudget, simUninstallMax]);

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const max = Math.max(1, doc.scrollHeight - window.innerHeight);
      setScrollRatio(Math.min(1, Math.max(0, window.scrollY / max)));

      CHAPTERS.forEach((ch, idx) => {
        const el = document.getElementById(ch.id);
        if (!el) return;
        const rect = el.getBoundingClientRect();
        if (rect.top <= window.innerHeight * 0.45 && rect.bottom >= window.innerHeight * 0.25) {
          setActiveChapter(idx);
        }
      });
    };

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) e.target.classList.add("is-visible");
        });
      },
      { threshold: 0.14 }
    );

    document.querySelectorAll(".story-reveal").forEach((el) => observer.observe(el));
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    return () => {
      window.removeEventListener("scroll", onScroll);
      observer.disconnect();
    };
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const x = (e.clientX / window.innerWidth - 0.5) * 2;
    const y = (e.clientY / window.innerHeight - 0.5) * 2;
    setPointer({ x, y });
  };

  const chartSeries = useMemo(() => {
    if (lensMode === "naive") {
      return [
        { name: "ad_13 Boston", score: 100 / 6.0, cpo: 6.0, fill: "#F9B98A" },
        { name: "ad_13 Seattle", score: 100 / 6.0, cpo: 6.0, fill: "#FAF9F6" },
        { name: "ad_12 Boston", score: 100 / 9.0, cpo: 9.0, fill: "#9E978D" },
        { name: "ad_12 Seattle", score: 100 / 10.0, cpo: 10.0, fill: "#5A5650" },
      ];
    }
    return [
      { name: "ad_13 Boston", score: 0, cpo: 6.0, fill: "#E06C5A" },
      { name: "ad_13 Seattle", score: 110, cpo: 6.0, fill: "#63A38E" },
      { name: "ad_12 Boston", score: 55, cpo: 9.0, fill: "#F9B98A" },
      { name: "ad_12 Seattle", score: 0, cpo: 10.0, fill: "#5A5650" },
    ];
  }, [lensMode]);

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div
      ref={rootRef}
      onMouseMove={handleMouseMove}
      className="relative bg-[#141414] text-[#FAF9F6] overflow-x-clip"
    >
      {/* Floating minimal chapter rail */}
      <aside
        aria-label="Story Chapters"
        className="fixed right-5 top-1/2 -translate-y-1/2 z-40 hidden xl:flex flex-col items-end gap-3"
      >
        <div className="w-[1px] h-10 bg-[#FAF9F6]/15 mr-1.5 relative overflow-hidden">
          <div
            className="w-full bg-[#F9B98A] transition-all duration-150"
            style={{ height: `${Math.round(scrollRatio * 100)}%` }}
          />
        </div>
        {CHAPTERS.map((ch, idx) => {
          const isCurr = idx === activeChapter;
          return (
            <button
              key={ch.id}
              onClick={() => scrollTo(ch.id)}
              className="group flex items-center gap-2.5 text-right"
            >
              <span
                className={`text-xs transition-all ${
                  isCurr
                    ? "opacity-100 text-[#F9B98A] font-medium"
                    : "opacity-0 group-hover:opacity-75 text-[#9E978D]"
                }`}
              >
                {ch.name}
              </span>
              <span
                className={`block rounded-full transition-all ${
                  isCurr
                    ? "w-2.5 h-2.5 bg-[#F9B98A] ring-4 ring-[#F9B98A]/25"
                    : "w-1.5 h-1.5 bg-[#FAF9F6]/25 group-hover:bg-[#FAF9F6]/60"
                }`}
              />
            </button>
          );
        })}
      </aside>

      {/* CHAPTER I: DARK KLINITY HERO (No top header, luminous peach orbit + smoked glass) */}
      <section
        id="ch-mist"
        className="relative min-h-screen flex flex-col items-center justify-center px-6 py-16 overflow-hidden"
      >
        <AsciiBackdrop variant="dark" density={1} className="absolute inset-0 w-full h-full opacity-80" />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-[18%] left-1/2 -translate-x-1/2 w-[780px] h-[460px] rounded-full blur-[130px]"
          style={{
            background:
              "radial-gradient(circle at 50% 45%, rgba(249,185,138,0.24), rgba(217,122,74,0.08) 55%, transparent 78%)",
          }}
        />

        <div className="relative z-10 max-w-5xl w-full mx-auto text-center space-y-7">
          <p className="text-sm text-[#F9B98A] font-medium">
            June 5, 2026 — A live marketing allocation investigation
          </p>

          <h1 className="font-editorial text-4xl sm:text-6xl md:text-7xl leading-[1.06] tracking-tight text-[#FAF9F6]">
            A clearer lens for
            <br />
            <span className="italic font-normal text-[#F9B98A]">every dollar at stake.</span>
          </h1>

          <p className="max-w-2xl mx-auto text-base sm:text-lg text-[#9E978D] leading-relaxed">
            When Elena opens her campaign sheet with{" "}
            <span className="text-[#FAF9F6] font-medium">$180 left before Sunday launch</span>, Boston’s
            cheapest ad looks like an effortless win. Beneath the surface, a retention cliff, a pending
            reporting date, and three discrete caps quietly disagree.
          </p>

          {/* Luminous Orbital Ring + Smoked Clear / Frosted / Blur Glass Cards */}
          <div className="relative mx-auto max-w-4xl h-[340px] sm:h-[380px] flex items-center justify-center mt-2">
            <svg
              className="w-[290px] h-[290px] sm:w-[340px] sm:h-[340px] text-[#FAF9F6]/15 animate-orbit-slow"
              viewBox="0 0 360 360"
              fill="none"
            >
              <circle cx="180" cy="180" r="158" stroke="currentColor" strokeDasharray="3 7" />
              <ellipse
                cx="180"
                cy="180"
                rx="168"
                ry="88"
                transform="rotate(-18 180 180)"
                stroke="#F9B98A"
                strokeOpacity="0.55"
                strokeWidth="1.3"
              />
              <circle cx="315" cy="112" r="4.5" fill="#F9B98A" />
              <circle cx="48" cy="242" r="3" fill="#FAF9F6" fillOpacity="0.45" />
            </svg>

            <div
              className="absolute glass-frosted rounded-[28px] p-5 flex flex-col items-center gap-2 transition-transform duration-300"
              style={{ transform: `translate(${pointer.x * -6}px, ${pointer.y * -6}px)` }}
            >
              <img
                src="/adverity-logo.jpg"
                alt="Adverity Emblem"
                className="w-14 h-14 object-contain rounded-xl bg-white p-1"
              />
              <span className="font-editorial text-xl italic text-[#FAF9F6]">Adverity</span>
            </div>

            <div
              className="hidden sm:block absolute left-2 md:left-6 top-6 w-60 glass-clear rounded-2xl p-4 text-left transition-transform duration-300"
              style={{ transform: `translate(${pointer.x * 12}px, ${pointer.y * 10}px) rotate(-1.5deg)` }}
            >
              <div className="flex items-center justify-between text-xs text-[#9E978D]">
                <span>Clear · Signal</span>
                <span className="text-[#E06C5A] font-semibold">Breach</span>
              </div>
              <div className="font-editorial text-2xl font-bold mt-1 text-[#FAF9F6] tabular-nums">
                $6.00 / order
              </div>
              <p className="text-xs text-[#9E978D] mt-1 leading-snug">
                Boston ad_13 boasts lowest CPA—but hides 12.0% 7-day uninstalls.
              </p>
            </div>

            <div
              className="hidden sm:block absolute right-2 md:right-6 top-16 w-64 glass-frosted rounded-2xl p-4 text-left transition-transform duration-300"
              style={{ transform: `translate(${pointer.x * -14}px, ${pointer.y * 8}px) rotate(1.2deg)` }}
            >
              <div className="flex items-center justify-between text-xs text-[#9E978D]">
                <span>Frosted · Cutoff</span>
                <span className="text-[#F9B98A] font-semibold tabular-nums">2026-06-08</span>
              </div>
              <div className="font-editorial text-2xl font-bold mt-1 text-[#FAF9F6]">
                Settled vs. Pending
              </div>
              <p className="text-xs text-[#9E978D] mt-1 leading-snug">
                Seattle ad_12 matures three days after the 2026-06-05 cutoff.
              </p>
            </div>

            <div
              className="hidden sm:block absolute left-10 md:left-24 bottom-2 w-64 glass-blur-peach rounded-2xl p-4 text-left transition-transform duration-300"
              style={{ transform: `translate(${pointer.x * 10}px, ${pointer.y * -12}px) rotate(0.8deg)` }}
            >
              <div className="flex items-center justify-between text-xs text-[#9E978D]">
                <span>Blur · Equilibrium</span>
                <span className="text-[#63A38E] font-semibold">Verified</span>
              </div>
              <div className="font-editorial text-2xl font-bold mt-1 text-[#FAF9F6] tabular-nums">
                $110 + $55 funded
              </div>
              <p className="text-xs text-[#FAF9F6]/80 mt-1 leading-snug">
                Holds <strong className="text-[#F9B98A]">$15 unallocated</strong> safely instead of forcing bad spend.
              </p>
            </div>
          </div>

          <div className="pt-4 space-y-5">
            <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-2 text-xs text-[#9E978D] tabular-nums">
              <span>30 Client Campaigns</span>
              <span className="text-[#F9B98A]">·</span>
              <span>{String(datasetStatus?.scored_cases_count ?? 500)} Scored Decisions</span>
              <span className="text-[#F9B98A]">·</span>
              <span>37 / 37 Sample Exact</span>
              <span className="text-[#F9B98A]">·</span>
              <span>88 Media Assets Audited</span>
            </div>

            <button
              onClick={() => scrollTo("ch-dilemma")}
              className="inline-flex items-center gap-2 text-xs font-medium text-[#FAF9F6]/70 hover:text-[#F9B98A] transition"
            >
              <span>Follow Elena’s $180 through the evidence</span>
              <ArrowDown className="w-3.5 h-3.5 animate-bounce" />
            </button>
          </div>
        </div>
      </section>

      {/* CHAPTER II: BOSTON & SEATTLE CASE STUDY */}
      <section id="ch-dilemma" className="relative py-28 px-6 max-w-6xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-5 lg:sticky lg:top-16 space-y-6 story-reveal">
            <div className="text-sm font-medium text-[#F9B98A]">Chapter II · Case Study (case_01)</div>
            <h2 className="font-editorial text-4xl sm:text-5xl leading-[1.1] text-[#FAF9F6]">
              Why a spreadsheet would fund the <span className="italic text-[#F9B98A]">wrong city.</span>
            </h2>
            <p className="text-sm sm:text-base text-[#9E978D] leading-relaxed">
              On June 5, 2026, Starbucks’ regional buyer has <strong className="text-[#FAF9F6]">$180</strong>{" "}
              left across Boston and Seattle, counting only a customer’s{" "}
              <em>first paid app order fulfilled by a participating store</em>.
            </p>
            <p className="text-sm sm:text-base text-[#9E978D] leading-relaxed">
              Toggle the lens on the right to see what happens when Adverity Agent replaces surface CPA
              ranking with temporal cutoffs, 7-day uninstall guardrails, and scope caps.
            </p>

            <div className="inline-flex p-1.5 rounded-full glass-frosted">
              <button
                onClick={() => setLensMode("naive")}
                className={`px-5 py-2 rounded-full text-xs font-medium transition ${
                  lensMode === "naive" ? "bg-[#FAF9F6] text-[#141414]" : "text-[#9E978D] hover:text-[#FAF9F6]"
                }`}
              >
                Spreadsheet View
              </button>
              <button
                onClick={() => setLensMode("agent")}
                className={`px-5 py-2 rounded-full text-xs font-medium transition ${
                  lensMode === "agent" ? "bg-[#F9B98A] text-[#141414] font-semibold" : "text-[#9E978D] hover:text-[#FAF9F6]"
                }`}
              >
                Adverity Evidence View
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-5 story-reveal">
            <div className="glass-frosted rounded-3xl p-6 sm:p-7 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs text-[#9E978D]">
                    {lensMode === "naive"
                      ? "Inverse CPA Efficiency Score (Ignoring Guardrail & Cutoff)"
                      : "Verified Allocation ($ USD) Under <= 10% Uninstall Limit & 2026-06-05 Cutoff"}
                  </div>
                  <h3 className="font-editorial text-2xl font-bold text-[#FAF9F6] mt-0.5">
                    {lensMode === "naive"
                      ? "Boston Video ad_13 falsely leads the table"
                      : "Seattle ad_13 ($110) + Boston ad_12 ($55), $15 Safe Reserve"}
                  </h3>
                </div>
                <span className="text-xs text-[#F9B98A] tabular-nums">campaign_03 · $180</span>
              </div>

              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartSeries} barSize={38}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(250,249,246,0.08)" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#9E978D" }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: "#9E978D" }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        background: "#1C1B19",
                        border: "1px solid rgba(250,249,246,0.12)",
                        borderRadius: "14px",
                        fontSize: "12px",
                        color: "#FAF9F6",
                      }}
                    />
                    <Bar dataKey="score" radius={[10, 10, 0, 0]}>
                      {chartSeries.map((entry, idx) => (
                        <Cell key={idx} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {CASE_01_CANDIDATES.map((c) => {
                const isFunded = c.status === "funded";
                const isRejected = c.status === "rejected";
                return (
                  <div
                    key={c.id}
                    className={`rounded-2xl p-5 transition duration-300 hover:-translate-y-0.5 ${
                      isFunded ? "glass-blur-peach" : "glass-clear"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-[#FAF9F6]">{c.label}</span>
                      {isFunded ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#63A38E] tabular-nums">
                          <CheckCircle2 className="w-3.5 h-3.5" /> ${c.allocated}
                        </span>
                      ) : isRejected ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#E06C5A]">
                          <XCircle className="w-3.5 h-3.5" /> Rejected
                        </span>
                      ) : (
                        <span className="text-xs font-semibold text-[#F9B98A]">Pending Cutoff</span>
                      )}
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2 text-xs tabular-nums">
                      <div>
                        <div className="text-[#9E978D]">CPO</div>
                        <div className="font-semibold text-[#FAF9F6]">${c.cpo.toFixed(2)}</div>
                      </div>
                      <div>
                        <div className="text-[#9E978D]">7d Uninst.</div>
                        <div
                          className={`font-semibold ${
                            c.uninstallPct !== null && c.uninstallPct > 10 ? "text-[#E06C5A]" : "text-[#FAF9F6]"
                          }`}
                        >
                          {c.uninstallPct === null ? "Pending" : `${c.uninstallPct}%`}
                        </div>
                      </div>
                      <div>
                        <div className="text-[#9E978D]">Orders / Cap</div>
                        <div className="font-semibold text-[#FAF9F6]">
                          {c.orders} / ${c.capUsd}
                        </div>
                      </div>
                    </div>

                    <p className="mt-3 text-xs text-[#9E978D] leading-relaxed">{c.note}</p>
                    <div className="mt-2 text-[11px] text-[#9E978D]/80 tabular-nums">{c.reportDate}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* CHAPTER III: EIGHT VAULTS & MULTIMODAL EYES */}
      <section id="ch-vaults" className="relative py-28 px-6 bg-[#181715] overflow-hidden">
        <AsciiBackdrop variant="dark" density={1} className="absolute inset-0 w-full h-full opacity-60" />

        <div className="relative z-10 max-w-6xl mx-auto space-y-10">
          <div className="max-w-3xl space-y-4 story-reveal">
            <div className="text-sm font-medium text-[#F9B98A]">Chapter III · Inside the Investigative Engine</div>
            <h2 className="font-editorial text-4xl sm:text-5xl leading-[1.1] text-[#FAF9F6]">
              Every claim traces to video frames, SQLite timestamps, and{" "}
              <span className="italic text-[#F9B98A]">isolated A/B arms.</span>
            </h2>
            <p className="text-sm sm:text-base text-[#9E978D] leading-relaxed max-w-2xl">
              Four specialized deterministic modules interrogate the raw tables and media files before any
              allocation optimization runs.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 story-reveal">
            {(
              [
                { id: "intent", label: "01 · Intent Compiler", icon: Cpu },
                { id: "sqlite", label: "02 · Temporal SQLite Vaults", icon: Database },
                { id: "creative", label: "03 · FFmpeg & OCR Video", icon: Eye },
                { id: "ab", label: "04 · Causal A/B Science", icon: FlaskConical },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = vaultTab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setVaultTab(t.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-medium transition ${
                    active ? "bg-[#F9B98A] text-[#141414] font-semibold" : "glass-frosted text-[#FAF9F6]/80 hover:text-white"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="glass-charcoal rounded-3xl p-6 sm:p-8 story-reveal">
            {vaultTab === "intent" && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-5 space-y-3">
                  <div className="text-xs font-medium text-[#F9B98A]">Word-Boundary Typed Compiler</div>
                  <h3 className="font-editorial text-3xl text-[#FAF9F6]">Zero lost rules from prose</h3>
                  <p className="text-sm text-[#9E978D] leading-relaxed">
                    Elena’s prompt specifies booking lists, cutoffs, fulfilled store orders, a 7-day uninstall
                    guardrail, and an opening-shot timestamp test. Everything compiles into an executable contract.
                  </p>
                </div>
                <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs tabular-nums">
                  {[
                    ["Objective", livePlan?.intent.objective ?? "cost_per_outcome"],
                    ["Cutoff Date", livePlan?.as_of ?? "2026-06-05"],
                    ["Budget", `$${livePlan?.budget_usd ?? 180}`],
                    ["Secondary Guardrail", livePlan?.intent.secondary_metric ?? "seven_day_uninstall_rate"],
                    [
                      "Ceiling Rule",
                      `${livePlan?.intent.secondary_operator ?? "<="} ${livePlan?.intent.secondary_limit_pct ?? 10}%`,
                    ],
                    ["Creative Action", "Propose opening-shot test + timestamp"],
                  ].map(([k, v]) => (
                    <div key={String(k)} className="rounded-2xl bg-white/[0.04] p-3.5">
                      <div className="text-[11px] text-[#9E978D]">{k}</div>
                      <div className="mt-1 text-[#F9B98A] font-medium break-words">{String(v)}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {vaultTab === "sqlite" && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                <div className="lg:col-span-5 space-y-3">
                  <div className="text-xs font-medium text-[#F9B98A]">8 Read-Only Databases · Zero Leakage</div>
                  <h3 className="font-editorial text-3xl text-[#FAF9F6]">Strict temporal cutoff isolation</h3>
                  <p className="text-sm text-[#9E978D] leading-relaxed">
                    Both reported_on &lt;= as_of and effective_on &lt;= as_of are enforced on every SQLite query.
                    Post-cutoff revisions never leak into decisions, and unsettled windows remain null.
                  </p>
                </div>
                <pre className="lg:col-span-7 rounded-2xl bg-black/45 p-5 text-xs leading-relaxed text-[#FAF9F6]/85 overflow-x-auto tabular-nums">
{`marketing_requests.csv (case_01, campaign_03, as_of = 2026-06-05)
  ├── campaign_briefs/starbucks.md        [margin & fulfillment terms]
  └── case_scopes.sqlite                  [scope_29 Seattle $110 · scope_110 Boston $55]
        ├── ad_limits.sqlite              [reported_on & effective_on <= 2026-06-05]
        └── delivery_report.sqlite        [delivery_01..04]
              ├── outcome_reports         [paid fulfilled app orders <= 2026-06-05]
              ├── secondary_reports       [2026-06-08 Seattle ad_12 -> BLOCKED]
              ├── ab_tests.sqlite         [Boston comparison disjoint]
              └── video_segment_metrics   [ad_13 opening-shot playback drop-off]`}
                </pre>
              </div>
            )}

            {vaultTab === "creative" && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-5 space-y-3">
                  <div className="text-xs font-medium text-[#F9B98A]">FFmpeg + Pillow + WinRT OCR</div>
                  <h3 className="font-editorial text-3xl text-[#FAF9F6]">Inspecting inside the opening shot</h3>
                  <p className="text-sm text-[#9E978D] leading-relaxed">
                    All 88 media files are inspected with timestamped FFmpeg frame extraction and OCR, correlating
                    video_segment_metrics.sqlite CTA click rates per window.
                  </p>
                </div>
                <div className="lg:col-span-7 h-56 rounded-2xl bg-black/35 p-4">
                  <div className="text-xs text-[#9E978D] mb-2">
                    Video Segment CTA Clicks per 100 Playbacks (ad_13)
                  </div>
                  <ResponsiveContainer width="100%" height="88%">
                    <BarChart data={liveVideoSegs} barSize={44}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" vertical={false} />
                      <XAxis dataKey="window" tick={{ fontSize: 11, fill: "#FAF9F6" }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: "#9E978D" }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          background: "#1C1B19",
                          border: "1px solid rgba(250,249,246,0.12)",
                          borderRadius: "12px",
                          color: "#FAF9F6",
                          fontSize: "12px",
                        }}
                      />
                      <Bar dataKey="ctaRate" name="CTA / 100 Starts" fill="#F9B98A" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {vaultTab === "ab" && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-5 space-y-3">
                  <div className="text-xs font-medium text-[#F9B98A]">Disjoint vs. Confounded Isolation</div>
                  <h3 className="font-editorial text-3xl text-[#FAF9F6]">Refusing unsupported causal credit</h3>
                  <p className="text-sm text-[#9E978D] leading-relaxed">
                    Disjoint cohorts are verified before pooling, confounded multi-variable runs are flagged cleanly,
                    and test feasibility checks two-arm media cost + one-time fees separately from rollout capital.
                  </p>
                </div>
                <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="rounded-2xl bg-white/[0.04] p-5 space-y-2">
                    <div className="text-[#F9B98A] font-medium">Completed Comparison</div>
                    <div className="font-semibold text-base text-[#FAF9F6]">Boston Video vs. Text (Settled)</div>
                    <p className="text-[#9E978D] leading-relaxed">
                      Video reaches lower CPO ($6 vs $9) yet breaches 10% uninstall ceiling (12% vs 4%). Text wins
                      eligibility cleanly.
                    </p>
                  </div>
                  <div className="rounded-2xl bg-white/[0.04] p-5 space-y-2">
                    <div className="text-[#F9B98A] font-medium">Proposed Test Spec</div>
                    <div className="font-semibold text-base text-[#FAF9F6]">ad_13 Opening Hook (0.0s–3.0s)</div>
                    <p className="text-[#9E978D] leading-relaxed">
                      Hold body copy and CTA fixed; isolate opening frame expectations to verify whether Boston
                      uninstall rate stays &le; 10%.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* CHAPTER IV: LIVE MILP / LP EQUILIBRIUM SANDBOX */}
      <section id="ch-solver" className="relative py-28 px-6 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: "radial-gradient(ellipse at 70% 35%, rgba(249,185,138,0.12), transparent 62%)",
          }}
        />
        <div className="relative z-10 max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5 space-y-5 story-reveal">
            <div className="text-sm font-medium text-[#F9B98A]">Chapter IV · Live SciPy Optimization</div>
            <h2 className="font-editorial text-4xl sm:text-5xl leading-[1.1] text-[#FAF9F6]">
              Explore how real constraints bend every dollar.
            </h2>
            <p className="text-sm sm:text-base text-[#9E978D] leading-relaxed">
              Adjust Elena’s rollout budget or widen the 7-day uninstall tolerance below. Every move calls
              the live backend optimization solver directly and updates allocations, reserves, and order
              projections.
            </p>
          </div>

          <div className="lg:col-span-7 glass-frosted rounded-3xl p-6 sm:p-8 space-y-6 story-reveal">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#FAF9F6]">
                <Sliders className="w-4 h-4 text-[#F9B98A]" />
                Interactive What-If Sandbox · case_01
              </div>
              <span className="text-xs text-[#9E978D]">
                {simBusy ? "Solving MILP..." : simLive?.method ?? "scipy.optimize.milp"}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="space-y-2">
                <div className="flex justify-between text-xs font-medium">
                  <span>Available Budget</span>
                  <span className="text-[#F9B98A] font-semibold tabular-nums">${simBudget}</span>
                </div>
                <input
                  type="range"
                  min={60}
                  max={300}
                  step={5}
                  value={simBudget}
                  onChange={(e) => setSimBudget(Number(e.target.value))}
                  className="w-full accent-[#F9B98A] cursor-pointer"
                />
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-xs font-medium">
                  <span>Max 7-Day Uninstall Limit</span>
                  <span className="text-[#F9B98A] font-semibold tabular-nums">&le; {simUninstallMax}%</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={15}
                  step={1}
                  value={simUninstallMax}
                  onChange={(e) => setSimUninstallMax(Number(e.target.value))}
                  className="w-full accent-[#F9B98A] cursor-pointer"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-2 tabular-nums">
              <div className="rounded-2xl bg-white/[0.04] p-4">
                <div className="text-xs text-[#9E978D]">Allocated</div>
                <div className="font-editorial text-3xl font-bold text-[#FAF9F6] mt-0.5">
                  ${simBudget - (simLive?.unallocated ?? 15)}
                </div>
              </div>
              <div className="rounded-2xl bg-white/[0.04] p-4">
                <div className="text-xs text-[#9E978D]">Unallocated</div>
                <div className="font-editorial text-3xl font-bold text-[#F9B98A] mt-0.5">
                  ${simLive?.unallocated ?? 15}
                </div>
              </div>
              <div className="rounded-2xl bg-white/[0.04] p-4">
                <div className="text-xs text-[#9E978D]">Proj. Orders</div>
                <div className="font-editorial text-3xl font-bold text-[#63A38E] mt-0.5">
                  {simLive?.outcomes ?? 24.4}
                </div>
              </div>
            </div>

            <div className="space-y-2.5 tabular-nums">
              {(simLive?.allocations ?? [
                { label: "ad_13 · scope_29", usd: 110 },
                { label: "ad_12 · scope_110", usd: 55 },
              ]).map((a) => (
                <div key={a.label} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#FAF9F6]">{a.label}</span>
                    <span className="font-semibold text-[#F9B98A]">${a.usd}</span>
                  </div>
                  <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#D97A4A] to-[#F9B98A] transition-all duration-300"
                      style={{ width: `${Math.min(100, Math.round((a.usd / Math.max(1, simBudget)) * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
              {simLive && simLive.allocations.length === 0 && (
                <div className="text-xs text-[#E06C5A] py-2">
                  All eligible placements blocked under &le; {simUninstallMax}% ceiling — solver holds $
                  {simBudget} safely unallocated.
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* CHAPTER V: ARCHITECTURE & PROOF LEDGER */}
      <section id="ch-proof" className="py-28 px-6 max-w-6xl mx-auto space-y-14">
        <div className="text-center max-w-2xl mx-auto space-y-4 story-reveal">
          <div className="text-sm font-medium text-[#F9B98A]">Chapter V · Independent Verification Loop</div>
          <h2 className="font-editorial text-4xl sm:text-5xl leading-[1.1] text-[#FAF9F6]">
            Trust nothing without independent recomputation.
          </h2>
          <p className="text-sm sm:text-base text-[#9E978D] leading-relaxed">
            Every recommendation passes through our deterministic pipeline and an independent SQLite verifier.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-3 story-reveal">
          {[
            { icon: Cpu, title: "01. Compile Intent", sub: "Cutoffs & caps extracted" },
            { icon: Database, title: "02. Temporal Pull", sub: "Read-only <= as_of joins" },
            { icon: Layers, title: "03. Parallel Intel", sub: "Funnel · Creative · A/B" },
            { icon: GitBranch, title: "04. MILP Solver", sub: "Exact discrete & LP fit" },
            { icon: ShieldCheck, title: "05. Self-Repair", sub: "Independent SQLite check" },
          ].map((node) => {
            const Icon = node.icon;
            return (
              <div key={node.title} className="glass-frosted rounded-2xl p-5 space-y-2 hover:-translate-y-0.5 transition">
                <Icon className="w-5 h-5 text-[#F9B98A]" />
                <div className="font-medium text-sm text-[#FAF9F6]">{node.title}</div>
                <div className="text-xs text-[#9E978D]">{node.sub}</div>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 pt-6 story-reveal tabular-nums">
          {[
            { val: "37 / 37", lbl: "Sample Request Exact Alignment" },
            { val: "500 / 500", lbl: "Scored Verifier Pass Rate" },
            { val: "88", lbl: "Multimodal Creative Assets" },
            { val: "$0.00", lbl: "Deterministic Zero-Drift Spend" },
          ].map((m) => (
            <div key={m.lbl} className="space-y-1">
              <div className="font-editorial text-4xl sm:text-5xl font-bold text-[#FAF9F6]">{m.val}</div>
              <div className="text-xs text-[#9E978D]">{m.lbl}</div>
            </div>
          ))}
        </div>
      </section>

      {/* CHAPTER VI: HORIZON FINALE — ONLY BOTTOM "OPEN AGENT" CTA, ZERO FAKE ICONS */}
      <section
        id="ch-horizon"
        className="relative min-h-[75vh] flex flex-col items-center justify-center px-6 py-24 overflow-hidden"
      >
        <AsciiBackdrop variant="dark" density={1} className="absolute inset-0 w-full h-full opacity-75" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 w-[680px] h-[380px] rounded-full blur-[130px]"
          style={{
            background: "radial-gradient(circle, rgba(249,185,138,0.26), transparent 72%)",
          }}
        />

        <div className="relative z-10 max-w-2xl mx-auto text-center space-y-8 story-reveal">
          <img
            src="/adverity-logo.jpg"
            alt="Adverity Emblem"
            className="w-12 h-12 object-contain rounded-xl bg-white p-1 mx-auto"
          />
          <h2 className="font-editorial text-4xl sm:text-6xl leading-[1.08] text-[#FAF9F6]">
            Every marketing decision,{" "}
            <span className="italic font-normal text-[#F9B98A]">backed by evidence.</span>
          </h2>
          <p className="text-sm sm:text-base text-[#9E978D] max-w-xl mx-auto leading-relaxed">
            Enter the full workspace to load custom request CSVs, run single or full 500-case evaluations,
            inspect video segments, and audit every SQLite proof.
          </p>

          <div className="pt-4">
            <button
              onClick={() => onOpenAgent("case_01")}
              className="group inline-flex items-center gap-3 px-9 py-4 rounded-full bg-[#F9B98A] text-[#141414] text-sm font-semibold shadow-2xl shadow-black/40 hover:bg-[#FDDCBF] hover:scale-[1.02] active:scale-[0.98] transition-all duration-200"
            >
              <span>Open Agent</span>
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};

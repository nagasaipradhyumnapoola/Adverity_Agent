import React, { useEffect, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Cpu,
  Database,
  Eye,
  FlaskConical,
  GitBranch,
  Layers,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Terminal,
} from "lucide-react";
import { TraceStep } from "../types";

interface FlowNodeDef {
  id: string;
  label: string;
  sublabel: string;
  x: number;
  y: number;
  w: number;
  h: number;
  accent: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NODES: FlowNodeDef[] = [
  { id: "intent_compiler", label: "Business Intent Compiler", sublabel: "Typed Contract & Cutoffs", x: 30, y: 120, w: 175, h: 66, accent: "emerald", icon: Cpu },
  { id: "temporal_evidence", label: "Temporal Evidence Engine", sublabel: "Read-Only SQLite <= as_of", x: 245, y: 120, w: 185, h: 66, accent: "blue", icon: Database },
  { id: "funnel_intel", label: "Funnel & Root-Cause", sublabel: "Stage Drop-off Diagnosis", x: 480, y: 18, w: 175, h: 58, accent: "amber", icon: Layers },
  { id: "creative_intel", label: "Multimodal Creative", sublabel: "FFmpeg • OCR • Clearances", x: 480, y: 92, w: 175, h: 58, accent: "purple", icon: Eye },
  { id: "experiment_intel", label: "Experiment Science", sublabel: "A/B Arms • Confounding", x: 480, y: 166, w: 175, h: 58, accent: "cyan", icon: FlaskConical },
  { id: "finance_intel", label: "Finance & Stress Math", sublabel: "CPO • Net Value • +1 Risk", x: 480, y: 240, w: 175, h: 58, accent: "emerald", icon: Activity },
  { id: "optimizer", label: "MILP / LP Optimizer", sublabel: "SciPy Caps & Guardrails", x: 705, y: 120, w: 175, h: 66, accent: "blue", icon: GitBranch },
  { id: "synthesizer", label: "Decision Synthesizer", sublabel: "Grounded Plan & Citations", x: 920, y: 55, w: 170, h: 62, accent: "emerald", icon: Sparkles },
  { id: "verifier", label: "Independent Verifier", sublabel: "Recompute + Repair Loop", x: 920, y: 185, w: 170, h: 66, accent: "emerald", icon: ShieldCheck },
];

const EDGES: Array<{ from: string; to: string; dashed?: boolean; label?: string }> = [
  { from: "intent_compiler", to: "temporal_evidence" },
  { from: "temporal_evidence", to: "funnel_intel" },
  { from: "temporal_evidence", to: "creative_intel" },
  { from: "temporal_evidence", to: "experiment_intel" },
  { from: "temporal_evidence", to: "finance_intel" },
  { from: "funnel_intel", to: "optimizer" },
  { from: "creative_intel", to: "optimizer" },
  { from: "experiment_intel", to: "optimizer" },
  { from: "finance_intel", to: "optimizer" },
  { from: "optimizer", to: "synthesizer" },
  { from: "synthesizer", to: "verifier" },
  { from: "verifier", to: "optimizer", dashed: true, label: "Repair Loop" },
];

interface Props {
  trace?: TraceStep[];
  caseId?: string;
  verdict?: string;
  compact?: boolean;
}

export const ArchitectureFlowchart: React.FC<Props> = ({ trace = [], caseId, verdict, compact = false }) => {
  const [selectedNodeId, setSelectedNodeId] = useState<string>("intent_compiler");
  const [replayIndex, setReplayIndex] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState(false);

  const effectiveSteps: TraceStep[] =
    trace.length > 0
      ? trace
      : [
          { step_id: "step_01", node_id: "intent_compiler", tool_name: "compile_business_intent", phase: "Phase 3", status: "ok", duration_ms: 0.4, summary: "Parse objective, cutoff, secondary guardrail, and natural-language caps.", inputs: {}, outputs: {} },
          { step_id: "step_02", node_id: "temporal_evidence", tool_name: "retrieve_reports_and_limits", phase: "Phase 4", status: "ok", duration_ms: 1.8, summary: "Query read-only SQLite snapshots with reported_on <= as_of and effective_on <= as_of.", inputs: {}, outputs: {} },
          { step_id: "step_03", node_id: "creative_intel", tool_name: "inspect_creatives_and_clearances", phase: "Phase 8", status: "ok", duration_ms: 0.9, summary: "Verify OCR, pixel ratios, copy language, and played video segment windows.", inputs: {}, outputs: {} },
          { step_id: "step_04", node_id: "funnel_intel", tool_name: "reconstruct_funnels_and_root_causes", phase: "Phase 5", status: "ok", duration_ms: 0.5, summary: "Reconstruct Impressions -> Clicks -> Action -> Outcome drop-offs.", inputs: {}, outputs: {} },
          { step_id: "step_05", node_id: "experiment_intel", tool_name: "analyze_ab_and_peer_experiments", phase: "Phase 9", status: "ok", duration_ms: 0.7, summary: "Reconstruct A/B arms, check disjoint pooling/confounding, price proposed tests.", inputs: {}, outputs: {} },
          { step_id: "step_06", node_id: "optimizer", tool_name: "solve_constrained_allocation", phase: "Phase 7", status: "ok", duration_ms: 1.4, summary: "Solve LP/MILP/exact block allocation under scope, ad, and shared caps.", inputs: {}, outputs: {} },
          { step_id: "step_07", node_id: "synthesizer", tool_name: "synthesize_decision_and_rationale", phase: "Phase 10", status: "ok", duration_ms: 0.3, summary: "Generate evidence-grounded rationale and schema-compliant JSON plan.", inputs: {}, outputs: {} },
          { step_id: "step_08", node_id: "verifier", tool_name: "independent_verification", phase: "Phase 10", status: "ok", duration_ms: 1.2, summary: "Independently recompute raw SQLite math, constraints, and cutoffs.", inputs: {}, outputs: {} },
        ];

  useEffect(() => {
    if (!isPlaying) return;
    if (replayIndex >= effectiveSteps.length - 1) {
      setIsPlaying(false);
      return;
    }
    const t = setTimeout(() => {
      const next = replayIndex + 1;
      setReplayIndex(next);
      setSelectedNodeId(effectiveSteps[next].node_id);
    }, 550);
    return () => clearTimeout(t);
  }, [isPlaying, replayIndex, effectiveSteps]);

  const startReplay = () => {
    setReplayIndex(0);
    setSelectedNodeId(effectiveSteps[0]?.node_id || "intent_compiler");
    setIsPlaying(true);
  };

  const nodeSteps = (nid: string) => {
    if (nid === "finance_intel") {
      return effectiveSteps.filter((s) => s.node_id === "finance_intel" || s.node_id === "funnel_intel");
    }
    return effectiveSteps.filter((s) => s.node_id === nid);
  };

  const activeStepNodeId = replayIndex >= 0 && effectiveSteps[replayIndex] ? effectiveSteps[replayIndex].node_id : null;
  const selectedSteps = nodeSteps(selectedNodeId);

  const nodeMap = Object.fromEntries(NODES.map((n) => [n.id, n]));

  return (
    <div className="rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white/90 dark:bg-obsidian-900/95 overflow-hidden">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-paper-300 dark:border-obsidian-700 bg-paper-50 dark:bg-obsidian-850">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
          <h3 className="font-editorial text-sm font-bold tracking-tight">
            Autonomous Decision Architecture &amp; Tool-Calling Graph
          </h3>
          {caseId && (
            <span className="font-mono text-[11px] px-2 py-0.5 rounded border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 text-zinc-600 dark:text-zinc-300">
              {caseId}
            </span>
          )}
          {verdict && (
            <span
              className={`font-mono text-[11px] px-2 py-0.5 rounded font-semibold ${
                verdict === "PASS"
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                  : "bg-red-500/15 text-red-700 dark:text-red-300 border border-red-500/30"
              }`}
            >
              VERIFIER: {verdict}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
            {effectiveSteps.length} tool calls • {effectiveSteps.reduce((acc, s) => acc + s.duration_ms, 0).toFixed(1)} ms total
          </span>
          <button
            onClick={startReplay}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-zinc-900 text-white dark:bg-emerald-500 dark:text-obsidian-950 hover:opacity-90 transition"
          >
            <Play className="w-3 h-3" />
            {isPlaying ? "Replaying..." : "Replay Execution"}
          </button>
          {replayIndex >= 0 && (
            <button
              onClick={() => {
                setIsPlaying(false);
                setReplayIndex(-1);
              }}
              className="p-1.5 rounded-lg border border-paper-300 dark:border-obsidian-700 hover:bg-paper-200 dark:hover:bg-obsidian-800"
              title="Reset replay"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Interactive SVG DAG */}
      <div className={`w-full overflow-x-auto paper-grain ${compact ? "p-2" : "p-4"}`}>
        <svg viewBox="0 0 1120 315" className="w-full min-w-[780px] h-auto select-none">
          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" className="fill-zinc-400 dark:fill-zinc-500" />
            </marker>
            <marker id="arrowActive" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" className="fill-emerald-500" />
            </marker>
          </defs>

          {/* Edges */}
          {EDGES.map((e, i) => {
            const a = nodeMap[e.from];
            const b = nodeMap[e.to];
            if (!a || !b) return null;
            if (e.dashed) {
              // Repair loopback path under optimizer/verifier
              const pathD = `M ${a.x + a.w / 2} ${a.y + a.h} C ${a.x + a.w / 2} ${a.y + a.h + 45}, ${b.x + b.w / 2} ${b.y + b.h + 110}, ${b.x + b.w / 2} ${b.y + b.h}`;
              return (
                <g key={i}>
                  <path
                    d={pathD}
                    fill="none"
                    className="stroke-amber-500/70"
                    strokeWidth={1.6}
                    strokeDasharray="4 4"
                    markerEnd="url(#arrow)"
                  />
                  <text
                    x={(a.x + b.x + b.w) / 2}
                    y={298}
                    textAnchor="middle"
                    className="fill-amber-600 dark:fill-amber-400 font-mono text-[10px]"
                  >
                    Targeted Repair Loop (bounded &lt;= 2)
                  </text>
                </g>
              );
            }
            const x1 = a.x + a.w;
            const y1 = a.y + a.h / 2;
            const x2 = b.x;
            const y2 = b.y + b.h / 2;
            const mx = (x1 + x2) / 2;
            const isActive = activeStepNodeId === e.from || activeStepNodeId === e.to;
            return (
              <path
                key={i}
                d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                fill="none"
                className={`${
                  isActive
                    ? "stroke-emerald-500 animate-flow-dash"
                    : "stroke-zinc-300 dark:stroke-zinc-700"
                }`}
                strokeWidth={isActive ? 2.2 : 1.5}
                markerEnd={isActive ? "url(#arrowActive)" : "url(#arrow)"}
              />
            );
          })}

          {/* Nodes */}
          {NODES.map((n) => {
            const steps = nodeSteps(n.id);
            const totalMs = steps.reduce((acc, s) => acc + s.duration_ms, 0);
            const isSelected = selectedNodeId === n.id;
            const isPulsing = activeStepNodeId === n.id;
            const hasFail = steps.some((s) => s.status === "failed");
            const Icon = n.icon;
            return (
              <g
                key={n.id}
                onClick={() => setSelectedNodeId(n.id)}
                className="cursor-pointer group"
              >
                <rect
                  x={n.x}
                  y={n.y}
                  width={n.w}
                  height={n.h}
                  rx={10}
                  className={`transition-all ${
                    isSelected || isPulsing
                      ? "fill-emerald-500/10 dark:fill-emerald-500/15 stroke-emerald-500"
                      : hasFail
                      ? "fill-red-500/10 stroke-red-500"
                      : "fill-white dark:fill-obsidian-850 stroke-paper-300 dark:stroke-obsidian-700 group-hover:stroke-zinc-500"
                  }`}
                  strokeWidth={isSelected || isPulsing ? 2 : 1.2}
                />
                <foreignObject x={n.x + 8} y={n.y + 7} width={n.w - 16} height={n.h - 14}>
                  <div className="flex flex-col justify-between h-full">
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${isSelected || isPulsing ? "text-emerald-600 dark:text-emerald-400" : "text-zinc-500 dark:text-zinc-400"}`} />
                        <span className="text-[11px] font-semibold truncate text-zinc-900 dark:text-zinc-100">
                          {n.label}
                        </span>
                      </div>
                      <span className="font-mono text-[9px] px-1 py-0.5 rounded bg-paper-200 dark:bg-obsidian-800 text-zinc-600 dark:text-zinc-300 shrink-0">
                        {totalMs.toFixed(1)}ms
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[9.5px] text-zinc-500 dark:text-zinc-400 truncate">{n.sublabel}</span>
                      {steps.length > 0 && (
                        <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
                      )}
                    </div>
                  </div>
                </foreignObject>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Selected Node Tool-Calling Telemetry Drawer */}
      <div className="border-t border-paper-300 dark:border-obsidian-700 bg-paper-50/80 dark:bg-obsidian-950/60 px-4 py-3">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <Terminal className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
              Node Inspector: {nodeMap[selectedNodeId]?.label}
            </span>
          </div>
          <span className="font-mono text-[11px] text-zinc-500">Click any node above to inspect tool payloads</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {selectedSteps.map((st) => (
            <div
              key={st.step_id}
              className="rounded-lg border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 p-2.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                  {st.step_id} • {st.tool_name}()
                </span>
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-paper-200 dark:bg-obsidian-800 text-zinc-600 dark:text-zinc-300">
                  {st.phase} • {st.duration_ms}ms
                </span>
              </div>
              <p className="text-zinc-700 dark:text-zinc-300 mb-1.5">{st.summary}</p>
              {(Object.keys(st.inputs).length > 0 || Object.keys(st.outputs).length > 0) && (
                <pre className="font-mono text-[10px] bg-paper-100 dark:bg-obsidian-950 p-2 rounded border border-paper-200 dark:border-obsidian-800 overflow-x-auto text-zinc-600 dark:text-zinc-400">
                  {JSON.stringify({ inputs: st.inputs, outputs: st.outputs }, null, 0)}
                </pre>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

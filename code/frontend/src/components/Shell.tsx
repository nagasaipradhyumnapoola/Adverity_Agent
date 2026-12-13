import React from "react";
import {
  Activity,
  Bot,
  Briefcase,
  Coins,
  Database,
  FileSearch,
  FlaskConical,
  LayoutGrid,
  Moon,
  Palette,
  Settings,
  Sun,
} from "lucide-react";
import { NavSection } from "../types";

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "overview", label: "Overview", icon: LayoutGrid },
  { id: "workspace", label: "Agent Workspace", icon: Bot },
  { id: "campaigns", label: "Campaigns", icon: Briefcase },
  { id: "budget", label: "Budget Intelligence", icon: Coins },
  { id: "creative", label: "Creative Studio", icon: Palette },
  { id: "experiments", label: "Experiments", icon: FlaskConical },
  { id: "evidence", label: "Evidence Centre", icon: FileSearch },
  { id: "runs", label: "Runs & Evaluation", icon: Activity },
  { id: "settings", label: "Settings", icon: Settings },
];

interface ShellProps {
  activeSection: NavSection;
  onSelectSection: (s: NavSection) => void;
  dark: boolean;
  onToggleDark: () => void;
  selectedCaseId: string;
  children: React.ReactNode;
}

export const Shell: React.FC<ShellProps> = ({
  activeSection,
  onSelectSection,
  dark,
  onToggleDark,
  selectedCaseId,
  children,
}) => {
  return (
    <div className="min-h-screen flex bg-obsidian-950 text-zinc-900 dark:text-zinc-100">
      {/* Obsidian Narrow Icon Rail (inspired by Reference #4) */}
      <aside className="w-16 shrink-0 flex flex-col items-center justify-between py-3 bg-obsidian-950 text-zinc-400 select-none z-20">
        <div className="flex flex-col items-center gap-2 w-full">
          <button
            onClick={() => onSelectSection("overview")}
            className="w-10 h-10 rounded-xl overflow-hidden border border-zinc-700 bg-white flex items-center justify-center mb-2 hover:scale-105 transition"
            title="Adverity Agent — Home"
          >
            <img src="/adverity-logo.jpg" alt="Adverity Agent Logo" className="w-9 h-9 object-contain" />
          </button>

          <nav className="flex flex-col items-center gap-1.5 w-full px-2">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onSelectSection(item.id)}
                  title={item.label}
                  className={`group relative w-10 h-10 rounded-xl flex items-center justify-center transition ${
                    active
                      ? "bg-white text-obsidian-950 shadow-sm"
                      : "text-zinc-400 hover:text-white hover:bg-zinc-800/70"
                  }`}
                >
                  <Icon className="w-[18px] h-[18px]" />
                  <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition absolute left-14 px-2.5 py-1 rounded-md bg-zinc-900 text-white text-[11px] font-medium whitespace-nowrap border border-zinc-700 shadow-lg z-50">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col items-center gap-2">
          <button
            onClick={onToggleDark}
            title={dark ? "Switch to Warm Paper Light Mode" : "Switch to Obsidian Dark Mode"}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-zinc-400 hover:text-white hover:bg-zinc-800/70 transition"
          >
            {dark ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
          </button>
          <button
            onClick={() => onSelectSection("evidence")}
            title="SQLite Provenance"
            className="w-8 h-8 rounded-full bg-gradient-to-tr from-emerald-500 via-amber-400 to-blue-500 flex items-center justify-center text-obsidian-950 font-bold text-[10px]"
          >
            <Database className="w-3.5 h-3.5" />
          </button>
        </div>
      </aside>

      {/* Rounded Inner Viewport (inspired by Reference #4 + Reference #2 editorial paper) */}
      <div className="flex-1 my-2 mr-2 rounded-2xl bg-paper-100 dark:bg-obsidian-900 border border-zinc-800/30 dark:border-obsidian-700 overflow-hidden flex flex-col min-w-0">
        {/* Top Editorial Masthead */}
        <header className="px-6 py-3 border-b border-paper-300 dark:border-obsidian-700 bg-paper-50/90 dark:bg-obsidian-950/70 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            {/* Boxed Wordmark inspired by ARCUS Reference #2 */}
            <div className="flex items-center gap-2.5 border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-obsidian-900 px-3 py-1.5">
              <img src="/adverity-logo.jpg" alt="Adverity Emblem" className="w-6 h-6 object-contain rounded-sm" />
              <span className="font-editorial text-xs font-bold tracking-[0.18em] uppercase text-zinc-900 dark:text-zinc-100">
                ADVERITY AGENT
              </span>
            </div>
            <span className="hidden sm:inline font-display italic text-base text-zinc-600 dark:text-zinc-400">
              Every marketing decision, backed by evidence.
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="font-mono text-[11px] px-2.5 py-1 rounded-md border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-850 text-zinc-600 dark:text-zinc-300">
              ACTIVE CASE: <strong className="text-emerald-700 dark:text-emerald-400">{selectedCaseId}</strong>
            </span>
            <span className="hidden md:inline font-mono text-[11px] px-2.5 py-1 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
              30 CAMPAIGNS • 500 SCORED • 37 SAMPLES
            </span>
          </div>
        </header>

        {/* Scrollable Content */}
        <main className="flex-1 overflow-y-auto p-5 lg:p-6 space-y-6">{children}</main>

        {/* Swiss Editorial Footer (Reference #2 + Reference #1 monospace strip) */}
        <footer className="border-t border-paper-300 dark:border-obsidian-700 bg-paper-50 dark:bg-obsidian-950/80 px-6 py-4">
          <div className="flex flex-wrap items-center justify-between gap-4 text-[11px] text-zinc-500 dark:text-zinc-400 font-mono">
            <span>adverity.agent • HackerRank Orchestrate Dec 2026</span>
            <span>Read-only SQLite + SciPy MILP/LP + FFmpeg/WinRT OCR + Independent Verifier</span>
            <span>37/37 Sample Match • 500/500 Verified</span>
          </div>
        </footer>
      </div>
    </div>
  );
};

import React from "react";
import { ArrowUpRight, Moon, Sun } from "lucide-react";
import { NavSection } from "../types";

const TOP_NAV: Array<{ id: NavSection; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "workspace", label: "Agent" },
  { id: "backend", label: "Backend" },
  { id: "intelligence", label: "Intelligence" },
  { id: "evidence", label: "Evidence" },
  { id: "runs", label: "Runs" },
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
    <div className="min-h-screen flex flex-col bg-paper-100 dark:bg-obsidian-950 text-zinc-900 dark:text-zinc-100">
      {/* Mindly-inspired Minimal Editorial Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-paper-300/80 dark:border-obsidian-800 bg-paper-100/90 dark:bg-obsidian-950/90 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto px-5 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Left: Clean Brand Wordmark */}
          <button
            onClick={() => onSelectSection("overview")}
            className="flex items-center gap-2.5 text-left group"
          >
            <img
              src="/adverity-logo.jpg"
              alt="Adverity Agent"
              className="w-8 h-8 object-contain rounded-md border border-paper-300 dark:border-obsidian-700 bg-white"
            />
            <span className="font-editorial text-sm font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
              Adverity<sup className="text-[10px] font-sans font-semibold text-emerald-600 ml-0.5">AI</sup>
            </span>
          </button>

          {/* Center: Floating Pill Navigation */}
          <nav className="hidden md:flex items-center gap-1 p-1 rounded-full bg-paper-200/80 dark:bg-obsidian-900 border border-paper-300 dark:border-obsidian-800">
            {TOP_NAV.map((item) => {
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onSelectSection(item.id)}
                  className={`px-4 py-1.5 rounded-full text-xs font-medium transition-all ${
                    active
                      ? "bg-white dark:bg-obsidian-800 text-zinc-900 dark:text-white shadow-sm"
                      : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right: Theme Toggle + Primary CTA */}
          <div className="flex items-center gap-2.5">
            <span className="hidden xl:inline font-mono text-[11px] px-2.5 py-1 rounded-full border border-paper-300 dark:border-obsidian-800 bg-white/70 dark:bg-obsidian-900 text-zinc-600 dark:text-zinc-400">
              {selectedCaseId}
            </span>
            <button
              onClick={onToggleDark}
              title={dark ? "Switch to Paper Light" : "Switch to Obsidian Dark"}
              className="w-8 h-8 rounded-full border border-paper-300 dark:border-obsidian-800 bg-white dark:bg-obsidian-900 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:border-zinc-500 transition"
            >
              {dark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={() => onSelectSection("workspace")}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-zinc-900 text-white dark:bg-white dark:text-obsidian-950 text-xs font-medium hover:opacity-90 transition"
            >
              Open Agent <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Mobile Nav Strip */}
        <div className="md:hidden flex items-center gap-1 overflow-x-auto px-4 pb-2.5">
          {TOP_NAV.map((item) => (
            <button
              key={item.id}
              onClick={() => onSelectSection(item.id)}
              className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap ${
                activeSection === item.id
                  ? "bg-zinc-900 text-white dark:bg-white dark:text-obsidian-950"
                  : "text-zinc-600 dark:text-zinc-400"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-5 lg:px-8 py-6">
        {children}
      </main>

      {/* Minimal Editorial Footer */}
      <footer className="border-t border-paper-300 dark:border-obsidian-800 bg-paper-50/70 dark:bg-obsidian-950">
        <div className="max-w-[1440px] mx-auto px-5 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
          <span>Adverity Agent • HackerRank Orchestrate Dec 2026</span>
          <span>30 Campaigns • 37/37 Sample Match • 500/500 Verified</span>
        </div>
      </footer>
    </div>
  );
};

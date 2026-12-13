import React from "react";
import { ArrowUpRight } from "lucide-react";
import { NavSection } from "../types";

const TOP_NAV: Array<{ id: NavSection; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "workspace", label: "Agent" },
  { id: "backend", label: "Backend" },
  { id: "runs", label: "Runs" },
];

interface ShellProps {
  activeSection: NavSection;
  onSelectSection: (s: NavSection) => void;
  children: React.ReactNode;
}

export const Shell: React.FC<ShellProps> = ({
  activeSection,
  onSelectSection,
  children,
}) => {
  return (
    <div className="min-h-screen flex flex-col bg-[#090A0D] text-zinc-100">
      <header className="sticky top-0 z-30 bg-[#090A0D]/85 backdrop-blur-md border-b border-white/[0.06]">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <button
            onClick={() => onSelectSection("overview")}
            className="flex items-center gap-2.5"
          >
            <img
              src="/adverity-logo.jpg"
              alt="Adverity Agent"
              className="w-7 h-7 object-contain rounded bg-white p-0.5"
            />
            <span className="font-editorial text-xl tracking-wide text-zinc-100">
              Adverity
            </span>
          </button>

          <nav className="flex items-center gap-1 p-1 rounded-full bg-[#12141B] border border-white/[0.08]">
            {TOP_NAV.map((item) => {
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onSelectSection(item.id)}
                  className={`px-4 py-1.5 rounded-full text-xs font-medium transition ${
                    active
                      ? "bg-[#E5B36A] text-[#090A0D]"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            onClick={() => onSelectSection("workspace")}
            className="hidden sm:inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full border border-white/15 bg-white/5 text-zinc-100 text-xs font-medium hover:border-[#E5B36A]/60 transition"
          >
            Open Agent <ArrowUpRight className="w-3.5 h-3.5 text-[#E5B36A]" />
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10">
        {children}
      </main>

      <footer className="max-w-6xl w-full mx-auto px-6 py-6 flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono text-zinc-500 border-t border-white/[0.05]">
        <span>Adverity Agent • HackerRank Orchestrate Dec 2026</span>
        <span>30 Campaigns • 37/37 Samples • 500/500 Verified</span>
      </footer>
    </div>
  );
};

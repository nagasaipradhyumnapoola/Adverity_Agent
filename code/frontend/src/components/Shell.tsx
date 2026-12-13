import React from "react";
import { NavSection } from "../types";

const NAV_ITEMS: Array<{ id: NavSection; label: string }> = [
  { id: "overview", label: "Story" },
  { id: "workspace", label: "Agent" },
  { id: "campaigns", label: "Campaigns" },
  { id: "backend", label: "Architecture" },
  { id: "runs", label: "Runs & Eval" },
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
  // Landing page renders edge-to-edge with zero top header and only a bottom CTA.
  if (activeSection === "overview") {
    return <div className="min-h-screen bg-[#FAF9F6] text-[#141414]">{children}</div>;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-[#141414]">
      <header className="sticky top-0 z-30 glass-frosted">
        <div className="max-w-7xl mx-auto px-6 h-14 flex items-center justify-between gap-6">
          <button
            onClick={() => onSelectSection("overview")}
            className="flex items-center gap-2.5 group"
          >
            <img
              src="/adverity-logo.jpg"
              alt="Adverity Agent"
              className="w-6 h-6 object-contain rounded-md"
            />
            <span className="font-editorial text-2xl font-semibold tracking-tight text-[#141414]">
              Adverity
            </span>
          </button>

          <nav className="flex items-center gap-1 sm:gap-6 overflow-x-auto">
            {NAV_ITEMS.map((item) => {
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onSelectSection(item.id)}
                  className={`relative py-4 text-xs sm:text-sm font-medium whitespace-nowrap transition-colors ${
                    active
                      ? "text-[#141414]"
                      : "text-[#5A5650] hover:text-[#141414]"
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-[#D97A4A] rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="hidden md:flex items-center gap-2 font-mono text-[11px] text-[#5A5650]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#3D6B5E]" />
            <span>500/500 Verified</span>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-5 sm:px-6 py-8">
        {children}
      </main>
    </div>
  );
};

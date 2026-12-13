import React, { useEffect, useState } from "react";
import { Database, Search } from "lucide-react";
import { api } from "../api";
import { DecisionPlan } from "../types";

interface Props {
  plan: DecisionPlan | null;
  activeSourceId: string | null;
  onSelectSourceId: (sid: string) => void;
}

export const EvidenceView: React.FC<Props> = ({ plan, activeSourceId, onSelectSourceId }) => {
  const [filter, setFilter] = useState("");
  const [lookupId, setLookupId] = useState(activeSourceId || "");
  const [record, setRecord] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    const sid = activeSourceId || plan?.evidence_refs[0]?.source_id;
    if (sid) {
      setLookupId(sid);
      api.evidence(sid).then(setRecord).catch(() => setRecord(null));
    }
  }, [activeSourceId, plan?.case_id]);

  const handleLookup = async (sid: string) => {
    setLookupId(sid);
    onSelectSourceId(sid);
    try {
      const r = await api.evidence(sid);
      setRecord(r);
    } catch {
      setRecord({ error: `Not found: ${sid}` });
    }
  };

  const refs = (plan?.evidence_refs || []).filter(
    (r) =>
      !filter ||
      r.source_id.toLowerCase().includes(filter.toLowerCase()) ||
      r.detail.toLowerCase().includes(filter.toLowerCase())
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-6 rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-950 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-editorial text-base font-bold">Evidence Centre ({refs.length})</h2>
          <div className="relative w-56">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-zinc-400" />
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter source_id..."
              className="w-full pl-8 pr-2.5 py-1 text-xs rounded-lg border border-paper-300 dark:border-obsidian-700 bg-paper-50 dark:bg-obsidian-900"
            />
          </div>
        </div>
        <div className="space-y-1.5 max-h-[640px] overflow-y-auto">
          {refs.map((r, i) => (
            <button
              key={i}
              onClick={() => handleLookup(r.source_id)}
              className={`w-full text-left rounded-lg border p-2.5 text-xs transition ${
                lookupId === r.source_id
                  ? "border-emerald-500 bg-emerald-500/8"
                  : "border-paper-200 dark:border-obsidian-800 hover:border-zinc-400"
              }`}
            >
              <div className="font-mono font-bold text-emerald-700 dark:text-emerald-400">{r.source_id}</div>
              <div className="text-zinc-600 dark:text-zinc-300 mt-0.5">{r.detail}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="lg:col-span-6 rounded-xl border border-paper-300 dark:border-obsidian-700 bg-white dark:bg-obsidian-950 p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-editorial text-base font-bold flex items-center gap-2">
            <Database className="w-4 h-4 text-blue-600" />
            Raw SQLite Source Inspector
          </h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleLookup(lookupId);
            }}
            className="flex gap-1.5"
          >
            <input
              value={lookupId}
              onChange={(e) => setLookupId(e.target.value)}
              placeholder="e.g. outcome-report_02"
              className="px-2.5 py-1 text-xs font-mono rounded border border-paper-300 dark:border-obsidian-700 bg-paper-50 dark:bg-obsidian-900"
            />
            <button className="px-2.5 py-1 rounded bg-zinc-900 text-white dark:bg-emerald-500 dark:text-obsidian-950 text-xs font-medium">
              Inspect
            </button>
          </form>
        </div>

        <pre className="font-mono text-xs bg-paper-50 dark:bg-obsidian-900 p-4 rounded-lg border border-paper-200 dark:border-obsidian-800 overflow-auto max-h-[600px]">
          {record ? JSON.stringify(record, null, 2) : "Select any evidence citation to view raw record."}
        </pre>
      </div>
    </div>
  );
};

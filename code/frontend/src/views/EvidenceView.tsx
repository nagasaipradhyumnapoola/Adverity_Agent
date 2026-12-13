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
      <div className="lg:col-span-6 glass-frosted rounded-3xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-editorial text-xl font-semibold text-[#141414]">
            Evidence Centre ({refs.length})
          </h2>
          <div className="relative w-52">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2 text-[#5A5650]" />
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter source_id..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-full bg-white/80 text-[#141414]"
            />
          </div>
        </div>
        <div className="space-y-2 max-h-[640px] overflow-y-auto">
          {refs.map((r, i) => (
            <button
              key={i}
              onClick={() => handleLookup(r.source_id)}
              className={`w-full text-left rounded-2xl p-3 text-xs transition ${
                lookupId === r.source_id
                  ? "bg-[#F9B98A]/30"
                  : "bg-white/65 hover:bg-white"
              }`}
            >
              <div className="font-mono font-semibold text-[#D97A4A]">{r.source_id}</div>
              <div className="text-[#5A5650] mt-0.5">{r.detail}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="lg:col-span-6 glass-frosted rounded-3xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-editorial text-xl font-semibold flex items-center gap-2 text-[#141414]">
            <Database className="w-4 h-4 text-[#D97A4A]" />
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
              className="px-3 py-1 text-xs font-mono rounded-full bg-white/80 text-[#141414]"
            />
            <button className="px-3.5 py-1 rounded-full bg-[#141414] text-[#FAF9F6] text-xs font-medium">
              Inspect
            </button>
          </form>
        </div>

        <pre className="font-mono text-xs bg-white/75 p-4 rounded-2xl overflow-auto max-h-[600px] text-[#141414]">
          {record ? JSON.stringify(record, null, 2) : "Select any evidence citation to inspect the raw SQLite record."}
        </pre>
      </div>
    </div>
  );
};

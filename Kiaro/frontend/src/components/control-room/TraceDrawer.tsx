import { useEffect, useState } from "react";
import { X } from "@phosphor-icons/react";
import { fetchTraceById, fetchTraces } from "../../api/client";
import type { TelemetryTrace, TraceListItem } from "../../types/kairo";

interface TraceDrawerProps {
  open: boolean;
  onClose: () => void;
  onSelectTrace: (trace: TelemetryTrace) => void;
}

export function TraceDrawer({ open, onClose, onSelectTrace }: TraceDrawerProps) {
  const [items, setItems] = useState<TraceListItem[]>([]);
  const [selectedJson, setSelectedJson] = useState<TelemetryTrace | null>(null);

  useEffect(() => {
    if (!open) return;
    void fetchTraces().then(setItems).catch(() => undefined);
  }, [open]);

  if (!open) return null;

  const handleLoad = async (traceId: string) => {
    try {
      const tr = await fetchTraceById(traceId);
      setSelectedJson(tr);
      onSelectTrace(tr);
    } catch {
      // Ignore transient error
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/65">
      <div className="flex h-full w-[min(480px,100vw)] flex-col border-l border-[#363b47] bg-[#2b2f38] p-4 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#363b47] pb-3">
          <h2 className="text-[15px] font-semibold text-[#f5f6f8]">SQLite Trace History</h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[#a6aab4] hover:bg-[#21242b] hover:text-[#f5f6f8]"
          >
            <X size={16} />
          </button>
        </div>

        <div className="mt-3 flex flex-1 flex-col gap-2 overflow-y-auto">
          {items.length === 0 ? (
            <p className="text-[13px] text-[#a6aab4]">No traces recorded yet.</p>
          ) : (
            items.map((item) => (
              <button
                key={item.trace_id}
                type="button"
                onClick={() => void handleLoad(item.trace_id)}
                className="flex flex-col rounded-[10px] border border-[#363b47] bg-[#181a1f] p-3 text-left transition-colors hover:border-[#638cff]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tabular text-[11px] font-semibold text-[#638cff]">{item.plan}</span>
                  <span className="font-mono-tabular text-[11px] text-[#33d17a]">{item.wall_ms.toFixed(0)} ms</span>
                </div>
                <span className="mt-1 line-clamp-2 text-[13px] text-[#f5f6f8]">{item.query}</span>
                <span className="font-mono-tabular mt-1 text-[10.5px] text-[#828794]">
                  {item.stop_reason} • C={item.calibrated_conf.toFixed(2)}
                </span>
              </button>
            ))
          )}
        </div>

        {selectedJson && (
          <div className="mt-3 max-h-[220px] overflow-auto rounded-[10px] border border-[#262932] bg-[#000000] p-3">
            <pre className="font-mono-tabular text-[11px] text-[#a6aab4]">
              {JSON.stringify(selectedJson, null, 2)}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}

import { useEffect, useState } from "react";
import { X } from "@phosphor-icons/react";
import { fetchTraceById, fetchTraces } from "../../api/client";
import { getPlanLabel } from "../../lib/dagMapper";
import type { ExecutionPlan, TelemetryTrace, TraceListItem } from "../../types/kairo";

interface TraceDrawerProps {
  open: boolean;
  onClose: () => void;
  onSelectTrace: (trace: TelemetryTrace) => void;
}

export function TraceDrawer({ open, onClose, onSelectTrace }: TraceDrawerProps) {
  const [items, setItems] = useState<TraceListItem[]>([]);

  useEffect(() => {
    if (!open) return;
    void fetchTraces().then(setItems).catch(() => undefined);
  }, [open]);

  if (!open) return null;

  const handleLoad = async (traceId: string) => {
    try {
      const tr = await fetchTraceById(traceId);
      onSelectTrace(tr);
      onClose();
    } catch {
      // Ignore transient error
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/65" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-[min(440px,100vw)] flex-col border-l border-[#363b47] bg-[#141518] p-4 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#262932] pb-3">
          <h2 className="text-[15px] font-semibold text-[#f5f6f8]">Conversation History</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close history"
            className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[#a6aab4] hover:bg-[#21242b] hover:text-[#f5f6f8]"
          >
            <X size={16} />
          </button>
        </div>

        <div className="mt-3 flex flex-1 flex-col gap-2 overflow-y-auto">
          {items.length === 0 ? (
            <p className="text-[13px] text-[#828794]">No past queries recorded yet.</p>
          ) : (
            items.map((item) => (
              <button
                key={item.trace_id}
                type="button"
                onClick={() => void handleLoad(item.trace_id)}
                className="flex flex-col rounded-[10px] border border-[#262932] bg-[#181a1f] p-3 text-left transition-colors hover:border-[#638cff]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] font-medium text-[#638cff]">
                    {getPlanLabel(item.plan as ExecutionPlan)}
                  </span>
                  <span className="font-mono-tabular text-[11px] text-[#33d17a]">
                    {(item.wall_ms / 1000).toFixed(2)}s
                  </span>
                </div>
                <span className="mt-1 line-clamp-2 text-[13px] text-[#f5f6f8]">{item.query}</span>
                <span className="mt-1 text-[11px] text-[#828794]">
                  {item.blocked ? "Blocked by Security Shield" : `${Math.round(item.calibrated_conf * 100)}% reliability`}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

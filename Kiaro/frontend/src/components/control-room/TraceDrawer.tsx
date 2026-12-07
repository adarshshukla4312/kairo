import { X } from "@phosphor-icons/react";
import { getPlanLabel } from "../../lib/dagMapper";
import type { TelemetryTrace } from "../../types/kairo";

interface TraceDrawerProps {
  open: boolean;
  sessionTraces: TelemetryTrace[];
  onClose: () => void;
  onSelectTrace: (trace: TelemetryTrace) => void;
}

export function TraceDrawer({ open, sessionTraces, onClose, onSelectTrace }: TraceDrawerProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/65" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-[min(420px,100vw)] flex-col border-l border-[#262932] bg-[#141518] p-4 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#22252e] pb-3">
          <div>
            <h2 className="text-[14px] font-medium text-[#f5f6f8]">Session History</h2>
            <p className="mt-0.5 text-[11.5px] text-[#828794]">
              Queries from your current session
            </p>
          </div>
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
          {sessionTraces.length === 0 ? (
            <p className="pt-2 text-[13px] text-[#828794]">
              No queries in this session yet.
            </p>
          ) : (
            sessionTraces.map((item) => (
              <button
                key={item.trace_id}
                type="button"
                onClick={() => {
                  onSelectTrace(item);
                  onClose();
                }}
                className="flex flex-col rounded-[8px] border border-[#22252e] bg-[#181a1f] p-3 text-left transition-colors hover:border-[#638cff]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] font-medium text-[#638cff]">
                    {getPlanLabel(item.plan)}
                  </span>
                  <span className="font-mono-tabular text-[11px] text-[#33d17a]">
                    {(item.wall_ms / 1000).toFixed(2)}s
                  </span>
                </div>
                <span className="mt-1 line-clamp-2 text-[13px] text-[#f5f6f8]">{item.query}</span>
                <span className="mt-1 text-[11px] text-[#828794]">
                  {item.blocked
                    ? "Blocked by Security Shield"
                    : `${Math.round(item.confidence.calibrated * 100)}% reliability`}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

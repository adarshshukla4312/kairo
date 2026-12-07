import { useState } from "react";
import { CaretDown, CaretUp } from "@phosphor-icons/react";
import type { DagNodeState } from "../../types/kairo";

interface ExecutionDagProps {
  nodes: DagNodeState[];
  isStreaming: boolean;
  plan?: string;
  wallMs?: number;
}

const DEFAULT_NODES: DagNodeState[] = [
  { id: "guard", label: "Prompt Guard 22M", status: "idle", latency_ms: 0, detail: "Pre-model air-gap" },
  { id: "gates", label: "ONNX Gates", status: "idle", latency_ms: 0, detail: "Simple & Web (~19 ms)" },
  { id: "clef", label: "Clef-Omni", status: "idle", latency_ms: 0, detail: "7-signal router" },
  { id: "exec", label: "Adaptive Tier", status: "idle", latency_ms: 0, detail: "VoI + SLA solver" },
  { id: "stop", label: "Optimal Stop", status: "idle", latency_ms: 0, detail: "Calibrated C_t" },
];

export function ExecutionDag({ nodes, isStreaming, plan, wallMs }: ExecutionDagProps) {
  const [collapsed, setCollapsed] = useState(false);
  const displayNodes = nodes.length > 0 ? nodes : DEFAULT_NODES;

  const styleForStatus = (status: DagNodeState["status"]) => {
    switch (status) {
      case "running":
        return "border-[#38bdf8] bg-[#0e2230] text-[#38bdf8] animate-pulse";
      case "succeeded":
        return "border-[#33d17a]/60 bg-[#10281c] text-[#33d17a]";
      case "escalated":
        return "border-[#f5a524]/70 bg-[#2b1f0d] text-[#f5a524]";
      case "blocked":
        return "border-[#ff5555] bg-[#2e1214] text-[#ff5555]";
      case "skipped":
        return "border-dashed border-[#363b47] bg-[#141518] text-[#525661]";
      default:
        return "border-[#262932] bg-[#141518] text-[#828794]";
    }
  };

  return (
    <section
      aria-label="Live Execution DAG"
      className="relative shrink-0 overflow-hidden rounded-[16px] border border-[#262932] bg-[#000000] px-4 py-3"
    >
      {/* Restrained top spotlight ONLY while actively streaming */}
      {isStreaming && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-16 transition-opacity duration-200"
          style={{
            background: "radial-gradient(ellipse at 50% 0%, rgba(26, 38, 255, 0.14), transparent 68%)",
          }}
        />
      )}

      <div className="relative flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="whitespace-nowrap text-[13px] font-semibold text-[#f5f6f8]">Execution DAG</h2>
          {plan && (
            <span className="font-mono-tabular whitespace-nowrap rounded-full border border-[#262932] bg-[#21242b] px-2.5 py-0.5 text-[11px] font-medium text-[#f5f6f8]">
              {plan}
            </span>
          )}
          {typeof wallMs === "number" && wallMs > 0 && (
            <span className="font-mono-tabular whitespace-nowrap text-[11.5px] text-[#33d17a]">
              {wallMs.toFixed(1)} ms
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="inline-flex items-center gap-1 rounded-[6px] px-2 py-1 text-[12px] text-[#828794] transition-colors hover:bg-[#181a1f] hover:text-[#f5f6f8]"
        >
          {collapsed ? <CaretDown size={14} /> : <CaretUp size={14} />}
          <span>{collapsed ? "Expand" : "Collapse"}</span>
        </button>
      </div>

      {!collapsed && (
        <div className="mt-3 flex items-center gap-2 overflow-x-auto pb-1">
          {displayNodes.map((node, idx) => (
            <div key={`${node.id}-${idx}`} className="flex shrink-0 items-center gap-2">
              <div className={`min-w-[138px] rounded-[8px] border px-3 py-2 ${styleForStatus(node.status)}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tabular text-[11px] font-semibold">{node.label}</span>
                  <span className="font-mono-tabular text-[10.5px] opacity-90">
                    {node.status === "skipped"
                      ? "0 ms"
                      : node.status === "blocked"
                      ? "X — STOP"
                      : `${(node.latency_ms ?? 0).toFixed(0)} ms`}
                  </span>
                </div>
                <div className="mt-0.5 truncate text-[11px] opacity-80">{node.detail || node.status}</div>
              </div>
              {idx < displayNodes.length - 1 && (
                <span
                  aria-hidden="true"
                  className={`h-[1px] w-4 shrink-0 ${
                    node.status === "blocked"
                      ? "bg-[#ff5555]/40"
                      : node.status === "escalated"
                      ? "bg-[#f5a524]"
                      : isStreaming
                      ? "bg-[#638cff]"
                      : "bg-[#262932]"
                  }`}
                />
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

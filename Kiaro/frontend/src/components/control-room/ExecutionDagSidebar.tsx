import { useEffect, useState } from "react";
import { CaretDown, Code, GitBranch, X } from "@phosphor-icons/react";
import type { TelemetryTrace } from "../../types/kairo";
import { getPlanLabel, mapTraceToStages, type MappedStage } from "../../lib/dagMapper";
import {
  ExecutionStage,
  ExecutionStageContent,
  ExecutionStageHeader,
  ExecutionStageMetricRow,
  ParallelStageGroup,
} from "../ui/execution-stage";

interface ExecutionDagSidebarProps {
  trace: TelemetryTrace | null;
  onClose: () => void;
}

function StageNode({ stage }: { stage: MappedStage }) {
  const hasDetails = Boolean(stage.summary || (stage.metrics && stage.metrics.length > 0));
  return (
    <div>
      <ExecutionStage
        title={stage.title}
        verdict={stage.verdict}
        outcome={stage.outcome}
        durationMs={stage.durationMs}
        defaultOpen={false}
      >
        <ExecutionStageHeader hasDetails={hasDetails} />
        {hasDetails && (
          <ExecutionStageContent>
            <p className="text-[#a6aab4]">{stage.summary}</p>
            {stage.metrics && stage.metrics.length > 0 && (
              <div className="divide-y divide-[#1c1e24] rounded-[6px] bg-[#0f0f0f]/60 px-3 py-1.5">
                {stage.metrics.map((m) => (
                  <ExecutionStageMetricRow
                    key={m.label}
                    label={m.label}
                    value={m.value}
                    highlight={m.highlight}
                  />
                ))}
              </div>
            )}
          </ExecutionStageContent>
        )}
      </ExecutionStage>

      {stage.children && stage.children.length > 0 && (
        <ParallelStageGroup label={stage.children.length > 1 ? "Ran in parallel" : "Concurrent sub-step"}>
          {stage.children.map((child) => (
            <StageNode key={child.id} stage={child} />
          ))}
        </ParallelStageGroup>
      )}
    </div>
  );
}

export function ExecutionDagSidebar({ trace, onClose }: ExecutionDagSidebarProps) {
  const [showRaw, setShowRaw] = useState(false);

  useEffect(() => {
    if (!trace) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [trace, onClose]);

  if (!trace) return null;

  const stages = mapTraceToStages(trace);
  const relPct = Math.round(trace.confidence.calibrated * 100);

  return (
    <aside
      aria-label="Execution DAG details"
      className="fixed inset-x-0 bottom-0 top-[52px] z-50 flex w-full flex-col border-l border-[#1f222a] bg-[#131418] lg:static lg:z-auto lg:h-full lg:w-[440px] lg:shrink-0"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#1f222a] px-4 py-3">
        <div className="flex items-center gap-2">
          <GitBranch size={15} className="text-[#638cff]" />
          <h2 className="text-[13.5px] font-semibold text-[#f5f6f8]">Execution DAG</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Execution DAG"
          className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[#828794] transition-colors hover:bg-white/[0.05] hover:text-[#f5f6f8]"
        >
          <X size={15} />
        </button>
      </div>

      {/* Selected Query + Clean Typographic Summary Strip (Zero Boxed KPI Cards) */}
      <div className="border-b border-[#1f222a] px-4 py-3">
        <p className="line-clamp-2 text-[13px] leading-snug text-[#f5f6f8]">{trace.query}</p>
        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px]">
          <span className={trace.under_sla ? "font-mono-tabular text-[#33d17a]" : "font-mono-tabular text-[#f5a524]"}>
            {(trace.wall_ms / 1000).toFixed(2)}s
          </span>
          <span className="text-[#5a5e68]">/</span>
          <span className="text-[#a6aab4]">{getPlanLabel(trace.plan)}</span>
          <span className="text-[#5a5e68]">/</span>
          <span className="font-mono-tabular text-[#a6aab4]">
            {trace.blocked ? "Blocked" : `${relPct}% reliability`}
          </span>
        </div>
      </div>

      {/* Flat Vertical Spine Timeline */}
      <div key={trace.trace_id} className="flex-1 divide-y divide-[#1c1e24] overflow-y-auto px-3 py-2">
        {stages.map((stage) => (
          <div key={stage.id} className="py-1">
            <StageNode stage={stage} />
          </div>
        ))}

        {/* Optional Power-User Raw JSON Disclosure */}
        <div className="px-2 pt-3 pb-2">
          <button
            type="button"
            onClick={() => setShowRaw((s) => !s)}
            className="inline-flex items-center gap-1.5 text-[12px] text-[#828794] transition-colors hover:text-[#f5f6f8]"
          >
            <Code size={13} />
            <span>{showRaw ? "Hide raw trace JSON" : "Raw trace JSON"}</span>
            <CaretDown size={11} className={showRaw ? "rotate-180 transition-transform" : "transition-transform"} />
          </button>
          {showRaw && (
            <pre className="font-mono-tabular mt-2 max-h-[240px] overflow-auto rounded-[6px] border border-[#1f222a] bg-[#0a0b0d] p-3 text-[11px] text-[#a6aab4]">
              {JSON.stringify(trace, null, 2)}
            </pre>
          )}
        </div>
      </div>
    </aside>
  );
}

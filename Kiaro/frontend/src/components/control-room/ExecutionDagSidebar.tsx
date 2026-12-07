import { useEffect, useState } from "react";
import {
  Brain,
  CaretDown,
  Check,
  Clock,
  Code,
  GitBranch,
  Lightning,
  MagnifyingGlass,
  Path,
  ShieldCheck,
  X,
} from "@phosphor-icons/react";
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

function stageIcon(key: MappedStage["iconKey"]) {
  switch (key) {
    case "shield":
      return <ShieldCheck size={14} weight="duotone" />;
    case "lightning":
      return <Lightning size={14} weight="duotone" />;
    case "search":
      return <MagnifyingGlass size={14} />;
    case "brain":
      return <Brain size={14} weight="duotone" />;
    case "path":
      return <Path size={14} />;
    case "clock":
      return <Clock size={14} />;
    default:
      return <Check size={14} weight="bold" />;
  }
}

function StageNode({ stage }: { stage: MappedStage }) {
  const hasDetails = Boolean(stage.summary || (stage.metrics && stage.metrics.length > 0));
  return (
    <div className="space-y-2">
      <ExecutionStage
        title={stage.title}
        verdict={stage.verdict}
        outcome={stage.outcome}
        durationMs={stage.durationMs}
        parallel={stage.parallel}
        defaultOpen={false}
      >
        <ExecutionStageHeader icon={stageIcon(stage.iconKey)} hasDetails={hasDetails} />
        {hasDetails && (
          <ExecutionStageContent>
            <p className="text-[#a6aab4]">{stage.summary}</p>
            {stage.metrics && stage.metrics.length > 0 && (
              <div className="space-y-1.5 rounded-[8px] border border-[#1c1e24] bg-[#0f0f0f] px-3 py-2">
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
        <ParallelStageGroup label={stage.children.length > 1 ? "Executed concurrently" : "Concurrent sub-step"}>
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
      className="fixed inset-x-0 bottom-0 top-[56px] z-50 flex w-full flex-col border-l border-[#262932] bg-[#141518] lg:static lg:z-auto lg:h-full lg:w-[460px] lg:shrink-0"
    >
      {/* Sidebar Header */}
      <div className="flex items-center justify-between border-b border-[#262932] px-4 py-3">
        <div className="flex items-center gap-2">
          <GitBranch size={16} weight="duotone" className="text-[#638cff]" />
          <h2 className="text-[14px] font-semibold text-[#f5f6f8]">Execution DAG</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Execution DAG"
          className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[#828794] transition-colors hover:bg-[#21242b] hover:text-[#f5f6f8]"
        >
          <X size={15} />
        </button>
      </div>

      {/* Selected Query & Compact Human Summary */}
      <div className="border-b border-[#1c1e24] bg-[#0f0f0f]/60 px-4 py-3">
        <p className="line-clamp-2 text-[13px] font-medium text-[#f5f6f8]">{trace.query}</p>
        <div className="mt-2.5 grid grid-cols-3 gap-2">
          <div className="rounded-[8px] border border-[#262932] bg-[#181a1f] px-2.5 py-1.5">
            <div className="text-[10.5px] text-[#828794]">Speed</div>
            <div
              className={`font-mono-tabular text-[13px] font-medium ${
                trace.under_sla ? "text-[#33d17a]" : "text-[#f5a524]"
              }`}
            >
              {(trace.wall_ms / 1000).toFixed(2)}s
            </div>
          </div>
          <div className="rounded-[8px] border border-[#262932] bg-[#181a1f] px-2.5 py-1.5">
            <div className="text-[10.5px] text-[#828794]">Strategy</div>
            <div className="truncate text-[12px] font-medium text-[#f5f6f8]">
              {getPlanLabel(trace.plan)}
            </div>
          </div>
          <div className="rounded-[8px] border border-[#262932] bg-[#181a1f] px-2.5 py-1.5">
            <div className="text-[10.5px] text-[#828794]">Reliability</div>
            <div className="font-mono-tabular text-[13px] font-medium text-[#f5f6f8]">
              {trace.blocked ? "Blocked" : `${relPct}%`}
            </div>
          </div>
        </div>
      </div>

      {/* Collapsible Stage List */}
      <div key={trace.trace_id} className="flex-1 space-y-2.5 overflow-y-auto px-4 py-3.5">
        {stages.map((stage) => (
          <StageNode key={stage.id} stage={stage} />
        ))}

        {/* Optional Power-User Raw JSON Disclosure */}
        <div className="pt-2">
          <button
            type="button"
            onClick={() => setShowRaw((s) => !s)}
            className="inline-flex items-center gap-1.5 text-[12px] text-[#828794] transition-colors hover:text-[#f5f6f8]"
          >
            <Code size={14} />
            <span>{showRaw ? "Hide raw trace JSON" : "View raw trace JSON"}</span>
            <CaretDown size={12} className={showRaw ? "rotate-180 transition-transform" : "transition-transform"} />
          </button>
          {showRaw && (
            <pre className="font-mono-tabular mt-2 max-h-[260px] overflow-auto rounded-[8px] border border-[#262932] bg-[#000000] p-3 text-[11px] text-[#a6aab4]">
              {JSON.stringify(trace, null, 2)}
            </pre>
          )}
        </div>
      </div>
    </aside>
  );
}

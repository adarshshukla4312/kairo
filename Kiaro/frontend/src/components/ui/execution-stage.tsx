import * as React from "react";
import * as CollapsiblePrimitive from "@radix-ui/react-collapsible";
import { CaretDown, Check, Clock, ShieldSlash, Sparkle, Warning, X } from "@phosphor-icons/react";
import { cn } from "../../lib/utils";

export type StageOutcome =
  | "passed"
  | "blocked"
  | "skipped"
  | "warning"
  | "running"
  | "info";

interface ExecutionStageContextValue {
  title: string;
  verdict: string;
  outcome: StageOutcome;
  durationMs?: number;
  parallel?: boolean;
  isOpen: boolean;
}

const ExecutionStageContext = React.createContext<ExecutionStageContextValue | null>(null);

function useExecutionStageContext() {
  const ctx = React.useContext(ExecutionStageContext);
  if (!ctx) {
    throw new Error("ExecutionStage subcomponents must be used inside <ExecutionStage>");
  }
  return ctx;
}

interface ExecutionStageProps {
  title: string;
  verdict: string;
  outcome: StageOutcome;
  durationMs?: number;
  parallel?: boolean;
  defaultOpen?: boolean;
  children?: React.ReactNode;
  className?: string;
}

export function ExecutionStage({
  title,
  verdict,
  outcome,
  durationMs,
  parallel = false,
  defaultOpen = false,
  children,
  className,
}: ExecutionStageProps) {
  const [isOpen, setIsOpen] = React.useState(defaultOpen);

  const value = React.useMemo(
    () => ({ title, verdict, outcome, durationMs, parallel, isOpen }),
    [title, verdict, outcome, durationMs, parallel, isOpen]
  );

  return (
    <ExecutionStageContext.Provider value={value}>
      <CollapsiblePrimitive.Root
        data-slot="execution-stage"
        open={isOpen}
        onOpenChange={setIsOpen}
        className={cn(
          "overflow-hidden rounded-[10px] border bg-[#181a1f] text-[#f5f6f8] transition-colors",
          outcome === "blocked"
            ? "border-[#ff5555]/60 bg-[#2e1214]/40"
            : outcome === "skipped"
            ? "border-dashed border-[#262932] bg-[#141518]/70"
            : "border-[#262932]",
          className
        )}
      >
        {children}
      </CollapsiblePrimitive.Root>
    </ExecutionStageContext.Provider>
  );
}

export function ExecutionStageHeader({
  icon,
  hasDetails = true,
  className,
}: {
  icon?: React.ReactNode;
  hasDetails?: boolean;
  className?: string;
}) {
  const { title, verdict, outcome, durationMs, parallel, isOpen } = useExecutionStageContext();

  const badgeStyle: Record<StageOutcome, { pill: string; icon: React.ReactNode }> = {
    passed: {
      pill: "bg-[#10281c] text-[#33d17a]",
      icon: <Check size={12} weight="bold" />,
    },
    blocked: {
      pill: "bg-[#2e1214] text-[#ff5555]",
      icon: <ShieldSlash size={12} weight="bold" />,
    },
    warning: {
      pill: "bg-[#2b1f0d] text-[#f5a524]",
      icon: <Warning size={12} weight="bold" />,
    },
    skipped: {
      pill: "bg-[#141518] text-[#828794]",
      icon: <Clock size={12} />,
    },
    running: {
      pill: "bg-[#0e2230] text-[#38bdf8]",
      icon: <Sparkle size={12} weight="fill" />,
    },
    info: {
      pill: "bg-[#0e2230] text-[#38bdf8]",
      icon: <Check size={12} weight="bold" />,
    },
  };

  const cfg = badgeStyle[outcome];

  return (
    <CollapsiblePrimitive.Trigger
      disabled={!hasDetails}
      className={cn(
        "flex w-full items-start gap-2.5 px-3 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#638cff]",
        hasDetails ? "cursor-pointer hover:bg-[#21242b]/60" : "cursor-default",
        className
      )}
    >
      <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] border border-[#262932] bg-[#141518] text-[#a6aab4]">
        {icon ?? <X size={13} />}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[13px] font-medium leading-snug text-[#f5f6f8]">{title}</span>
          {parallel && (
            <span className="rounded-full border border-[#262932] bg-[#141518] px-1.5 py-0.5 text-[10px] font-medium text-[#638cff]">
              Parallel
            </span>
          )}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
              cfg.pill
            )}
          >
            {cfg.icon}
            {verdict}
          </span>
          {typeof durationMs === "number" && (
            <span className="font-mono-tabular text-[11px] text-[#828794]">
              {durationMs === 0 ? "0 ms" : `${durationMs.toFixed(0)} ms`}
            </span>
          )}
        </div>
      </div>

      {hasDetails && (
        <CaretDown
          size={14}
          className={cn(
            "mt-1 shrink-0 text-[#828794] transition-transform duration-200",
            isOpen && "rotate-180"
          )}
        />
      )}
    </CollapsiblePrimitive.Trigger>
  );
}

export function ExecutionStageContent({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <CollapsiblePrimitive.Content
      className={cn(
        "overflow-hidden border-t border-[#1c1e24] bg-[#141518]/60 data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down",
        className
      )}
    >
      <div className="space-y-2.5 px-3 py-2.5 text-[12.5px] leading-relaxed text-[#a6aab4]">
        {children}
      </div>
    </CollapsiblePrimitive.Content>
  );
}

export function ExecutionStageMetricRow({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: "good" | "warn" | "bad";
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[#828794]">{label}</span>
      <span
        className={cn(
          "font-mono-tabular text-right text-[12px]",
          highlight === "good"
            ? "text-[#33d17a]"
            : highlight === "warn"
            ? "text-[#f5a524]"
            : highlight === "bad"
            ? "text-[#ff5555]"
            : "text-[#f5f6f8]"
        )}
      >
        {value}
      </span>
    </div>
  );
}

export function ParallelStageGroup({
  label,
  children,
}: {
  label?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="relative ml-3 space-y-2 border-l-2 border-[#262932] pl-3.5">
      {label && (
        <div className="text-[11px] font-medium text-[#638cff]">{label}</div>
      )}
      {children}
    </div>
  );
}

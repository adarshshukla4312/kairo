import { useEffect, useMemo, useState } from "react";
import { GitBranch, X } from "@phosphor-icons/react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { TelemetryTrace } from "@/types/kairo";
import { getPlanLabel } from "@/lib/dagMapper";
import { mapTraceToTimeline } from "@/lib/timelineMapper";
import { AgentTrace } from "@/components/ui/agent-trace";
import { cn } from "@/lib/utils";

interface ExecutionDagSidebarProps {
  trace: TelemetryTrace | null;
  onClose: () => void;
}

export function ExecutionDagSidebar({ trace, onClose }: ExecutionDagSidebarProps) {
  const [selectedSpanId, setSelectedSpanId] = useState<string | null>(null);
  const reduceMotion = useReducedMotion();

  const timeline = useMemo(() => (trace ? mapTraceToTimeline(trace) : null), [trace]);

  useEffect(() => {
    if (timeline) {
      setSelectedSpanId(timeline.defaultSelectedId);
    }
  }, [timeline]);

  useEffect(() => {
    if (!trace) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [trace, onClose]);

  const activeId =
    timeline && selectedSpanId && timeline.detailsById[selectedSpanId]
      ? selectedSpanId
      : timeline?.defaultSelectedId ?? "";
  const activeDetail = timeline ? timeline.detailsById[activeId] : undefined;
  const orderedIds = timeline ? timeline.orderedSteps.map((s) => s.id) : [];
  const stepIndex = Math.max(0, orderedIds.indexOf(activeId));
  const stepCount = orderedIds.length;

  const goStep = (delta: number) => {
    if (stepCount === 0) return;
    const nextIdx = (stepIndex + delta + stepCount) % stepCount;
    setSelectedSpanId(orderedIds[nextIdx]);
  };

  return (
    <AnimatePresence>
      {trace && timeline && (
        <div className="fixed inset-0 z-50 flex justify-end">
          {/* Out-of-Focus Camera Depth Scrim */}
          <motion.div
            aria-hidden="true"
            initial={reduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/50 backdrop-blur-[10px] backdrop-saturate-75"
          />

          {/* 70% Right Slide-Over Rounded Waterfall Pane */}
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="Execution DAG waterfall"
            initial={reduceMotion ? false : { x: "100%" }}
            animate={{ x: 0 }}
            exit={reduceMotion ? undefined : { x: "100%" }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 flex h-full w-full flex-col overflow-hidden border border-[#242834] bg-[#131418] md:my-3 md:mr-3 md:h-[calc(100%-1.5rem)] md:w-[70vw] md:min-w-[680px] md:max-w-[1120px] md:rounded-[20px]"
          >
            {/* Pane Header */}
            <div className="flex shrink-0 items-center justify-between gap-4 border-b border-[#1f222a] px-5 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <GitBranch size={16} className="shrink-0 text-[#828794]" />
                <h2 className="shrink-0 text-[14.5px] font-semibold tracking-[-0.01em] text-[#f5f6f8]">
                  Execution DAG
                </h2>
                <span className="hidden text-[#5a5e68] sm:inline">·</span>
                <p className="hidden truncate text-[13px] text-[#a6aab4] sm:block">{trace.query}</p>
              </div>

              <div className="flex shrink-0 items-center gap-3">
                <div className="font-mono-tabular hidden items-center gap-2 text-[12px] text-[#828794] lg:flex">
                  <span className={trace.blocked ? "text-[#ff5555]" : "text-[#f5f6f8]"}>
                    {(trace.wall_ms / 1000).toFixed(2)}s
                  </span>
                  <span>·</span>
                  <span className="font-sans text-[#d2d6df]">
                    {getPlanLabel(trace.plan, trace.tool_outputs?.baseline_arch as string | undefined)}
                  </span>
                  <span>·</span>
                  <span>
                    {trace.blocked
                      ? "0 AI calls"
                      : (trace.tool_outputs?.baseline_arch as string | undefined) === "FIXED_LARGE_DIRECT"
                        ? "Unverified baseline"
                        : `${Math.round(trace.confidence.calibrated * 100)}% confidence`}
                  </span>
                  <span>·</span>
                  <span>${trace.cost.total_equiv_usd.toFixed(5)}</span>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close Execution DAG"
                  className="flex h-7 w-7 items-center justify-center rounded-[8px] text-[#828794] transition-colors hover:bg-white/[0.06] hover:text-[#f5f6f8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#638cff]"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Body */}
            <div key={trace.trace_id} className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {/* Plain-English Run Summary */}
              <div
                className={cn(
                  "flex flex-col gap-1 rounded-[12px] border px-4 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4",
                  trace.blocked
                    ? "border-[#ff5555]/35 bg-[#2e1214]/45"
                    : "border-[#22252e] bg-[#17191f]"
                )}
              >
                <div className="min-w-0 flex-1">
                  <p className="mb-1 line-clamp-1 text-[13px] font-medium text-[#f5f6f8] sm:hidden">
                    {trace.query}
                  </p>
                  <p className={cn("text-[13.5px] font-semibold", trace.blocked ? "text-[#ff5555]" : "text-[#f5f6f8]")}>
                    {timeline.headline}
                  </p>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-[#b4b8c2]">
                    {timeline.narrative}
                  </p>
                </div>
                <span className="font-mono-tabular shrink-0 text-[11.5px] text-[#828794] lg:hidden">
                  {(trace.wall_ms / 1000).toFixed(2)}s · ${trace.cost.total_equiv_usd.toFixed(5)}
                </span>
              </div>

              {/* Full Live-Executing Waterfall */}
              <AgentTrace
                key={trace.trace_id}
                spans={timeline.spans}
                duration={timeline.totalMs}
                runId={timeline.runLabel}
                model={timeline.modelSummary}
                headerTone={trace.blocked ? "error" : "ok"}
                selectedSpanId={activeId}
                defaultTime={0}
                autoPlay={true}
                loop={false}
                speed={0.55}
                showRuler={true}
                showTransport={true}
                showTokens={true}
                showSpeedToggle={true}
                seekOnSelect="smart"
                labelWidth={210}
                rowHeight={30}
                onSpanSelect={(span) => setSelectedSpanId(span.id)}
              />

              {/* 2-Column Bottom Inspector (Selected Step + Hierarchical Steps Tree) */}
              <div className="grid gap-4 lg:grid-cols-12">
                {/* Left 7 cols: Engaging Plain-English Step Details */}
                <div className="lg:col-span-7">
                  {activeDetail && (
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.section
                        key={activeDetail.id}
                        aria-label="Selected step details"
                        initial={reduceMotion ? false : { opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={reduceMotion ? undefined : { opacity: 0, y: -4 }}
                        transition={{ duration: 0.14 }}
                        className="flex h-full flex-col rounded-[12px] border border-[#242834] bg-[#16181e] p-4"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="truncate text-[11.5px] font-medium text-[#828794]">
                              {activeDetail.stepGroup}
                            </span>
                            <span
                              className={cn(
                                "shrink-0 rounded-full border px-2 py-0.5 text-[10.5px] font-medium",
                                activeDetail.outcome === "blocked"
                                  ? "border-[#ff5555]/40 bg-[#2e1214] text-[#ff5555]"
                                  : "border-[#2a2e39] bg-[#1d2028] text-[#d2d6df]"
                              )}
                            >
                              {activeDetail.badge}
                            </span>
                          </div>

                          {stepCount > 1 && (
                            <div className="flex shrink-0 items-center gap-1">
                              <span className="font-mono-tabular mr-1 text-[11px] text-[#828794]">
                                {stepIndex + 1}/{stepCount}
                              </span>
                              <button
                                type="button"
                                onClick={() => goStep(-1)}
                                aria-label="Previous step"
                                className="flex h-6 w-6 items-center justify-center rounded-[6px] border border-[#262932] bg-[#1b1d24] text-[#a6aab4] transition-colors hover:border-[#363b47] hover:text-[#f5f6f8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#638cff]"
                              >
                                <ChevronLeft size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() => goStep(1)}
                                aria-label="Next step"
                                className="flex h-6 w-6 items-center justify-center rounded-[6px] border border-[#262932] bg-[#1b1d24] text-[#a6aab4] transition-colors hover:border-[#363b47] hover:text-[#f5f6f8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#638cff]"
                              >
                                <ChevronRight size={13} />
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="mt-2.5 flex items-baseline justify-between gap-3">
                          <h3 className="text-[15px] font-semibold text-[#f5f6f8]">
                            {activeDetail.title}
                          </h3>
                          <span className="font-mono-tabular shrink-0 text-[12px] text-[#828794]">
                            {activeDetail.durationLabel}
                          </span>
                        </div>

                        <div className="mt-3 space-y-3">
                          <div>
                            <h4 className="text-[11px] font-medium tracking-wide text-[#828794]">
                              What happened
                            </h4>
                            <p className="mt-1 text-[13px] leading-[1.6] text-[#e5e7ec]">
                              {activeDetail.whatHappened}
                            </p>
                          </div>

                          <div>
                            <h4 className="text-[11px] font-medium tracking-wide text-[#828794]">
                              Why KAIRO chose this
                            </h4>
                            <p className="mt-1 text-[12.5px] leading-[1.6] text-[#a6aab4]">
                              {activeDetail.whyChosen}
                            </p>
                          </div>
                        </div>

                        {activeDetail.metrics.length > 0 && (
                          <dl className="mt-4 divide-y divide-[#20232c] rounded-[8px] border border-[#20232c] bg-[#101115] px-3 py-1">
                            {activeDetail.metrics.map((m) => (
                              <div key={m.label} className="flex items-baseline justify-between gap-3 py-1.5 text-[12px]">
                                <dt className="text-[#828794]">{m.label}</dt>
                                <dd
                                  className={cn(
                                    "font-mono-tabular text-right",
                                    m.highlight === "bad" ? "text-[#ff5555]" : "text-[#f5f6f8]"
                                  )}
                                >
                                  {m.value}
                                </dd>
                              </div>
                            ))}
                          </dl>
                        )}
                      </motion.section>
                    </AnimatePresence>
                  )}
                </div>

                {/* Right 5 cols: Hierarchical All Steps Tree */}
                <div className="lg:col-span-5">
                  <div className="flex h-full flex-col rounded-[12px] border border-[#22252e] bg-[#16181e] p-3.5">
                    <div className="mb-2.5 flex items-center justify-between px-1">
                      <span className="text-[12.5px] font-medium text-[#d2d6df]">
                        All steps ({stepCount})
                      </span>
                      <span className="text-[11px] text-[#828794]">Click to inspect</span>
                    </div>
                    <ol className="flex-1 space-y-0.5 overflow-y-auto pr-1">
                      {timeline.orderedSteps.map((node) => {
                        const step = timeline.detailsById[node.id];
                        if (!step) return null;
                        const isSelected = node.id === activeId;
                        const isChild = node.depth > 0;
                        return (
                          <li key={node.id} className={isChild ? "relative" : "pt-0.5 first:pt-0"}>
                            {isChild && (
                              <>
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute bottom-0 left-3.5 top-0 w-px bg-[#262a34]"
                                />
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute left-3.5 top-1/2 h-px w-2 bg-[#262a34]"
                                />
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => setSelectedSpanId(node.id)}
                              className={cn(
                                "flex w-full cursor-pointer items-center justify-between gap-2 rounded-[7px] py-1.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#638cff]",
                                isChild ? "pl-7 pr-2.5 text-[12px]" : "px-2.5 text-[12.5px]",
                                isSelected
                                  ? "bg-[#1e2330] text-white"
                                  : isChild
                                    ? "text-[#a6aab4] hover:bg-white/[0.03] hover:text-[#f5f6f8]"
                                    : "text-[#e5e7ec] hover:bg-white/[0.035] hover:text-white"
                              )}
                            >
                              <span
                                className={cn(
                                  "truncate",
                                  isChild ? "font-normal" : "font-medium",
                                  step.outcome === "blocked" && "text-[#ff5555]"
                                )}
                              >
                                {step.title}
                              </span>
                              <span className="font-mono-tabular shrink-0 text-[11px] text-[#828794]">
                                {step.durationLabel}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                </div>
              </div>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}

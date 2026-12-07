import { Component, type ReactNode, useEffect, useRef, useState } from "react";
import { fetchHealth, streamInfer } from "./api/client";
import { BenchmarksView } from "./components/control-room/BenchmarksView";
import { CompareView } from "./components/control-room/CompareView";
import {
  ConversationStream,
  PROMPT_SUGGESTIONS,
  type ChatTurn,
} from "./components/control-room/ConversationStream";
import { ExecutionDagSidebar } from "./components/control-room/ExecutionDagSidebar";
import { TopControlBar, type ControlRoomTab } from "./components/control-room/TopControlBar";
import { TraceDrawer } from "./components/control-room/TraceDrawer";
import { KairoChatDock } from "./components/kairo/KairoChatDock";
import type {
  HealthStatus,
  InputMode,
  PolicyMode,
  STTTelemetry,
  TelemetryTrace,
} from "./types/kairo";

class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean; message: string }> {
  state = { hasError: false, message: "" };
  static getDerivedStateFromError(err: Error) {
    return { hasError: true, message: err.message };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#0f0f0f] p-6 text-[#f5f6f8]">
          <p className="text-[15px] font-medium text-[#ff5555]">UI Render Error: {this.state.message}</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: "" })}
            className="mt-3 rounded-[8px] bg-[#0007cd] px-4 py-2 text-[13px] font-medium text-[#f5f6f8]"
          >
            Recover
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ControlRoomTab>("chat");
  const [policyMode, setPolicyMode] = useState<PolicyMode>("auto");
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [dagTrace, setDagTrace] = useState<TelemetryTrace | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [stageText, setStageText] = useState("Routing...");
  const [tracesOpen, setTracesOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    void fetchHealth().then(setHealth).catch(() => undefined);
  }, []);

  const cyclePolicy = () => {
    setPolicyMode((p) => (p === "auto" ? "eco" : p === "eco" ? "high_assurance" : "auto"));
  };

  const handleSubmit = async (payload: {
    query: string;
    input_mode: InputMode;
    media_id?: string | null;
    has_captured_frame?: boolean;
    stt?: STTTelemetry | null;
  }) => {
    if (isRunning) return;
    const turnId = Math.random().toString(36).slice(2);
    setTurns((prev) => [...prev, { id: turnId, query: payload.query, pending: true }]);
    setStageText("Routing...");
    setIsRunning(true);

    const ctrl = new AbortController();
    abortRef.current = ctrl;

    try {
      await streamInfer(
        {
          query: payload.query,
          input_mode: payload.input_mode,
          policy_mode: policyMode,
          media_id: payload.media_id,
          has_captured_frame: payload.has_captured_frame,
          stt: payload.stt,
        },
        {
          onStage: (stage) => setStageText(stage),
          onFinal: (tr) => {
            setTurns((prev) =>
              prev.map((t) => (t.id === turnId ? { ...t, trace: tr, pending: false } : t))
            );
          },
        },
        ctrl.signal
      );
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        const msg = err instanceof Error ? err.message : "Inference failed";
        setTurns((prev) =>
          prev.map((t) => (t.id === turnId ? { ...t, pending: false, error: msg } : t))
        );
      }
    } finally {
      abortRef.current = null;
      setIsRunning(false);
    }
  };

  const handleAbort = () => {
    abortRef.current?.abort();
    setIsRunning(false);
  };

  const handleInspectDag = (tr: TelemetryTrace) => {
    setDagTrace((cur) => (cur?.trace_id === tr.trace_id ? null : tr));
  };

  const isEmpty = turns.length === 0;

  return (
    <ErrorBoundary>
      <div className="flex h-[100dvh] flex-col overflow-hidden bg-[#0f0f0f] text-[#f5f6f8]">
        <TopControlBar
          activeTab={activeTab}
          onTabChange={setActiveTab}
          policyMode={policyMode}
          onPolicyChange={setPolicyMode}
          health={health}
          onOpenTraces={() => setTracesOpen(true)}
        />

        {activeTab === "chat" && (
          <main className="flex min-h-0 flex-1 overflow-hidden">
            {isEmpty ? (
              /* Centered Composer-First Welcome (Zero Bento Card Grid) */
              <div className="flex flex-1 flex-col items-center justify-center px-4 pb-10">
                <h1 className="mb-10 text-center text-[26px] font-medium tracking-[-0.03em] text-[#f5f6f8] sm:text-[28px]">
                  What can Kairo figure out?
                </h1>

                <div className="w-full max-w-[540px]">
                  <KairoChatDock
                    policyMode={policyMode}
                    onCyclePolicy={cyclePolicy}
                    isRunning={isRunning}
                    stageText={stageText}
                    onAbort={handleAbort}
                    onSubmit={(p) => void handleSubmit(p)}
                  />
                </div>

                <div className="mt-6 flex max-w-[580px] flex-wrap items-center justify-center gap-2">
                  {PROMPT_SUGGESTIONS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => void handleSubmit({ query: item.query, input_mode: "text" })}
                      className="rounded-full border border-[#22252e] bg-[#141518] px-3 py-1.5 text-[12.5px] text-[#a6aab4] transition-colors hover:border-[#363b47] hover:text-[#f5f6f8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#638cff]"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              /* Active Editorial Conversation Stream + Docked Composer */
              <div className="flex min-h-0 min-w-0 flex-1 flex-col px-4 pb-4">
                <ConversationStream
                  turns={turns}
                  selectedTraceId={dagTrace?.trace_id ?? null}
                  onInspectDag={handleInspectDag}
                />

                <div className="shrink-0 pt-2">
                  <KairoChatDock
                    policyMode={policyMode}
                    onCyclePolicy={cyclePolicy}
                    isRunning={isRunning}
                    stageText={stageText}
                    onAbort={handleAbort}
                    onSubmit={(p) => void handleSubmit(p)}
                  />
                </div>
              </div>
            )}

            <ExecutionDagSidebar trace={dagTrace} onClose={() => setDagTrace(null)} />
          </main>
        )}

        {activeTab === "compare" && (
          <main className="min-h-0 flex-1 overflow-y-auto">
            <CompareView policyMode={policyMode} />
          </main>
        )}

        {activeTab === "benchmarks" && (
          <main className="min-h-0 flex-1 overflow-y-auto">
            <BenchmarksView />
          </main>
        )}

        <TraceDrawer
          open={tracesOpen}
          onClose={() => setTracesOpen(false)}
          onSelectTrace={(tr) => {
            setTurns((prev) => {
              if (prev.some((t) => t.trace?.trace_id === tr.trace_id)) return prev;
              return [...prev, { id: tr.trace_id, query: tr.query, trace: tr }];
            });
            setDagTrace(tr);
            setActiveTab("chat");
          }}
        />
      </div>
    </ErrorBoundary>
  );
}

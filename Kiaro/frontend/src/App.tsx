import { Component, type ReactNode, useEffect, useRef, useState } from "react";
import { X } from "@phosphor-icons/react";
import { fetchHealth, streamInfer } from "./api/client";
import { BenchmarksView } from "./components/control-room/BenchmarksView";
import { CompareView } from "./components/control-room/CompareView";
import { ConversationStream, type ChatTurn } from "./components/control-room/ConversationStream";
import { ExecutionDag } from "./components/control-room/ExecutionDag";
import { TelemetryRail } from "./components/control-room/TelemetryRail";
import { TopControlBar, type ControlRoomTab } from "./components/control-room/TopControlBar";
import { TraceDrawer } from "./components/control-room/TraceDrawer";
import { KairoChatDock } from "./components/kairo/KairoChatDock";
import type {
  DagNodeState,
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
  const [activeTrace, setActiveTrace] = useState<TelemetryTrace | null>(null);
  const [liveNodes, setLiveNodes] = useState<DagNodeState[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [stageText, setStageText] = useState("Routing...");
  const [tracesOpen, setTracesOpen] = useState(false);
  const [telemetryOpen, setTelemetryOpen] = useState(false);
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
    setLiveNodes([]);
    setStageText("Routing...");
    setIsRunning(true);

    const ctrl = new AbortController();
    abortRef.current = ctrl;

    try {
      const finalTrace = await streamInfer(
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
          onNode: (node) =>
            setLiveNodes((prev) => {
              const idx = prev.findIndex((n) => n.id === node.id);
              if (idx === -1) return [...prev, node];
              const next = [...prev];
              next[idx] = node;
              return next;
            }),
          onFinal: (tr) => {
            setActiveTrace(tr);
            setLiveNodes(tr.dag_nodes);
            setTurns((prev) =>
              prev.map((t) => (t.id === turnId ? { ...t, trace: tr, pending: false } : t))
            );
          },
        },
        ctrl.signal
      );

      if (finalTrace) {
        setActiveTrace(finalTrace);
      }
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
        showTelemetryToggle={activeTab === "chat"}
        telemetryOpen={telemetryOpen}
        onToggleTelemetry={() => setTelemetryOpen((o) => !o)}
      />

      {activeTab === "chat" && (
        <main className="grid min-h-0 flex-1 grid-cols-1 gap-4 p-4 xl:grid-cols-[minmax(0,1.35fr)_400px]">
          {/* Primary Stage: DAG + Conversation Stream + Kairo Morphing Chat Dock */}
          <div className="flex min-h-0 min-w-0 flex-col gap-3 overflow-x-hidden">
            <ExecutionDag
              nodes={liveNodes}
              isStreaming={isRunning}
              plan={activeTrace?.plan}
              wallMs={activeTrace?.wall_ms}
            />

            <ConversationStream
              turns={turns}
              onSelectPreset={(q) =>
                void handleSubmit({ query: q, input_mode: "text" })
              }
              onSelectTrace={(tr) => {
                setActiveTrace(tr);
                setLiveNodes(tr.dag_nodes);
              }}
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

          {/* Telemetry Inspector Rail */}
          <div
            className={`${
              telemetryOpen ? "fixed inset-y-[56px] right-0 z-40 w-full max-w-[360px] overflow-y-auto overflow-x-hidden border-l border-[#262932] bg-[#0f0f0f] p-3" : "hidden"
            } min-h-0 min-w-0 xl:static xl:block xl:w-auto xl:max-w-none xl:border-l-0 xl:p-0`}
          >
            {telemetryOpen && (
              <div className="mb-2 flex items-center justify-between xl:hidden">
                <span className="text-[12px] font-medium text-[#a6aab4]">Telemetry Inspector</span>
                <button
                  type="button"
                  aria-label="Close telemetry inspector"
                  onClick={() => setTelemetryOpen(false)}
                  className="flex h-7 w-7 items-center justify-center rounded-[6px] bg-[#181a1f] text-[#a6aab4] hover:text-[#f5f6f8]"
                >
                  <X size={14} />
                </button>
              </div>
            )}
            <TelemetryRail trace={activeTrace} />
          </div>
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
          setActiveTrace(tr);
          setLiveNodes(tr.dag_nodes);
          setActiveTab("chat");
        }}
      />
      </div>
    </ErrorBoundary>
  );
}

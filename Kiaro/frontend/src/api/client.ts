import type {
  CompareAllResponse,
  CompareResponse,
  DagNodeState,
  HealthStatus,
  InputMode,
  PolicyMode,
  STTTelemetry,
  TelemetryTrace,
  TraceListItem,
} from "../types/kairo";

export interface StreamCallbacks {
  onStage?: (stage: string) => void;
  onNode?: (node: DagNodeState) => void;
  onRouting?: (info: { plan: string; band: string; skipped_clef: boolean }) => void;
  onSecurityTerminated?: (info: { trace_id: string; source: string; malicious_prob: number; message: string }) => void;
  onFinal?: (trace: TelemetryTrace) => void;
}

export async function fetchHealth(): Promise<HealthStatus> {
  const res = await fetch("/api/v1/health");
  if (!res.ok) throw new Error(`Health check failed: ${res.status}`);
  return res.json();
}

export async function uploadMedia(blob: Blob, filename = "frame.webp"): Promise<{ media_id: string; raw_kb: number }> {
  const fd = new FormData();
  fd.append("file", blob, filename);
  const res = await fetch("/api/v1/media/upload", { method: "POST", body: fd });
  if (!res.ok) throw new Error(`Media upload failed: ${res.status}`);
  return res.json();
}

export async function transcribeAudio(blob: Blob): Promise<{ text: string; stt: STTTelemetry }> {
  const fd = new FormData();
  const mime = (blob.type || "audio/webm").toLowerCase();
  const ext = mime.includes("mp4") ? "mp4" : mime.includes("ogg") ? "ogg" : mime.includes("wav") ? "wav" : "webm";
  fd.append("file", blob, `speech.${ext}`);
  const res = await fetch("/api/v1/audio/transcribe", { method: "POST", body: fd });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`STT failed (${res.status}): ${detail.slice(0, 140)}`);
  }
  return res.json();
}

export async function streamInfer(
  payload: {
    query: string;
    input_mode: InputMode;
    policy_mode: PolicyMode;
    media_id?: string | null;
    media_ids?: string[];
    has_captured_frame?: boolean;
    explicit_image_upload?: boolean;
    stt?: STTTelemetry | null;
  },
  callbacks: StreamCallbacks,
  signal?: AbortSignal
): Promise<TelemetryTrace | null> {
  const res = await fetch("/api/v1/infer/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok || !res.body) {
    throw new Error(`Stream failed: ${res.status}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finalTrace: TelemetryTrace | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let sepIdx = buffer.indexOf("\n\n");
    while (sepIdx !== -1) {
      const rawEvent = buffer.slice(0, sepIdx);
      buffer = buffer.slice(sepIdx + 2);
      let eventName = "message";
      let dataStr = "";
      for (const line of rawEvent.split("\n")) {
        if (line.startsWith("event:")) eventName = line.slice(6).trim();
        else if (line.startsWith("data:")) dataStr += line.slice(5).trim();
      }
      if (dataStr) {
        const parsed = JSON.parse(dataStr);
        if (eventName === "stage_update") callbacks.onStage?.(parsed.stage);
        else if (eventName === "node_state") callbacks.onNode?.(parsed);
        else if (eventName === "routing_decision") callbacks.onRouting?.(parsed);
        else if (eventName === "security_terminated") callbacks.onSecurityTerminated?.(parsed);
        else if (eventName === "final_response") {
          finalTrace = parsed as TelemetryTrace;
          callbacks.onFinal?.(finalTrace);
        }
      }
      sepIdx = buffer.indexOf("\n\n");
    }
  }
  return finalTrace;
}

export async function runCompare(
  query: string,
  baseline: "FIXED_SMALL" | "FIXED_LARGE_DIRECT" | "FIXED_LARGE_SERIAL" | "OLD_SERIAL_KAIRO",
  policy_mode: PolicyMode
): Promise<CompareResponse> {
  const res = await fetch("/api/v1/compare", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, baseline, policy_mode }),
  });
  if (!res.ok) throw new Error(`Compare failed: ${res.status}`);
  return res.json();
}

export async function runCompareAll(
  query: string,
  policy_mode: PolicyMode
): Promise<CompareAllResponse> {
  const res = await fetch("/api/v1/compare/all", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, policy_mode }),
  });
  if (!res.ok) throw new Error(`Compare all failed: ${res.status}`);
  return res.json();
}

export async function fetchTraces(): Promise<TraceListItem[]> {
  const res = await fetch("/api/v1/traces");
  if (!res.ok) throw new Error(`Traces fetch failed: ${res.status}`);
  const body = await res.json();
  return body.traces || [];
}

export async function fetchTraceById(traceId: string): Promise<TelemetryTrace> {
  const res = await fetch(`/api/v1/traces/${traceId}`);
  if (!res.ok) throw new Error(`Trace fetch failed: ${res.status}`);
  return res.json();
}

export async function fetchBenchmarksReport(): Promise<Record<string, unknown>> {
  const res = await fetch("/api/v1/benchmarks/report");
  if (!res.ok) throw new Error(`Benchmarks fetch failed: ${res.status}`);
  return res.json();
}

export interface MiniBenchmarkCase {
  expected_plan: string;
  purpose: string;
  query: string;
  answer: string;
  actual_plan: string;
  wall_ms: number;
  under_sla: boolean;
  llm_calls: number;
  skipped_clef: boolean;
  verified: boolean;
  escalated: boolean;
  blocked: boolean;
  calibrated_conf: number;
  total_equiv_usd: number;
  total_tokens: number;
  stop_reason: string;
  citations: string[];
  calls: Array<{ role: string; model: string; wall_ms: number; ok: boolean }>;
}

export async function runMiniBenchmark(): Promise<{
  cases: MiniBenchmarkCase[];
  under_sla_pct: number;
  avg_ms: number;
}> {
  const res = await fetch("/api/v1/benchmarks/run", { method: "POST" });
  if (!res.ok) throw new Error(`Mini benchmark failed: ${res.status}`);
  return res.json();
}

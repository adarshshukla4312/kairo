import type { TelemetryTrace } from "../../types/kairo";

interface TelemetryRailProps {
  trace: TelemetryTrace | null;
}

function SignalBar({
  label,
  value,
  threshold = 0.55,
}: {
  label: string;
  value: number;
  threshold?: number;
}) {
  const pct = Math.max(0, Math.min(100, value * 100));
  const hit = value >= threshold;
  return (
    <div className="flex items-center gap-2.5">
      <span className="w-[106px] shrink-0 truncate text-[12px] text-[#a6aab4]">{label}</span>
      <div className="relative h-[6px] flex-1 overflow-hidden rounded-[4px] bg-[#141518]">
        <div
          className={`h-full rounded-[4px] transition-all duration-200 ${
            hit ? "bg-[#638cff]" : "bg-[#525661]"
          }`}
          style={{ width: `${pct}%` }}
        />
        <span
          aria-hidden="true"
          className="absolute inset-y-0 border-r border-dashed border-[#828794]/60"
          style={{ left: `${threshold * 100}%` }}
        />
      </div>
      <span className="font-mono-tabular w-[38px] text-right text-[11px] text-[#f5f6f8]">
        {value.toFixed(2)}
      </span>
    </div>
  );
}

export function TelemetryRail({ trace }: TelemetryRailProps) {
  if (!trace) {
    return (
      <aside
        aria-label="Telemetry Inspector"
        className="flex h-full flex-col gap-3 rounded-[12px] border border-[#1c1e24] bg-[#141518] p-3.5"
      >
        <div className="rounded-[12px] border border-[#262932] bg-[#181a1f] p-4">
          <h3 className="text-[14px] font-semibold text-[#f5f6f8]">Telemetry Inspector</h3>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#828794]">
            Run any query or demo preset to inspect live ONNX gate scores, Clef-Omni 7-signal routing, 3D VoI budget allocation, calibrated confidence, and dual cost accounting.
          </p>
        </div>
      </aside>
    );
  }

  const totalCallMs = Math.max(
    1,
    trace.calls.reduce((acc, c) => acc + c.wall_ms, 0) + trace.security.latency_ms
  );

  return (
    <aside
      aria-label="Telemetry Inspector"
      className="flex w-full min-w-0 flex-col gap-3 overflow-y-auto rounded-[12px] border border-[#1c1e24] bg-[#141518] p-3.5"
    >
      {/* Card 1: ONNX Gates & Clef 7-Signal Routing */}
      <div className="rounded-[12px] border border-[#262932] bg-[#181a1f] p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-[14px] font-semibold text-[#f5f6f8]">Clef & ONNX Gates</h3>
          <span className="font-mono-tabular text-[11px] text-[#828794]">
            {trace.signals.skipped_clef ? "Clef skipped" : "Single-trip Clef"}
          </span>
        </div>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          <span className="font-mono-tabular rounded-[6px] border border-[#262932] bg-[#141518] px-2 py-1 text-[11px] text-[#a6aab4]">
            p_simple: <strong className="text-[#f5f6f8]">{trace.gates.p_simple.toFixed(2)}</strong>
          </span>
          <span className="font-mono-tabular rounded-[6px] border border-[#262932] bg-[#141518] px-2 py-1 text-[11px] text-[#a6aab4]">
            p_web: <strong className="text-[#f5f6f8]">{trace.gates.p_web.toFixed(2)}</strong>
          </span>
          <span className="font-mono-tabular rounded-[6px] border border-[#262932] bg-[#141518] px-2 py-1 text-[11px] text-[#a6aab4]">
            p_mal:{" "}
            <strong className={trace.security.malicious_prob >= 0.85 ? "text-[#ff5555]" : "text-[#33d17a]"}>
              {trace.security.malicious_prob.toFixed(2)}
            </strong>
          </span>
        </div>

        <div className="mt-3 flex flex-col gap-2">
          <SignalBar label="High Risk" value={trace.signals.high_risk} threshold={0.55} />
          <SignalBar label="Irred. Ambiguity" value={trace.signals.irreducible_ambiguity} threshold={0.58} />
          <SignalBar label="Trap Risk" value={trace.signals.trap_risk} threshold={0.5} />
          <SignalBar label="Needs Calc" value={trace.signals.needs_calc} threshold={0.45} />
          <SignalBar label="Needs Web" value={trace.signals.needs_web} threshold={0.65} />
          <SignalBar label="Needs KB" value={trace.signals.needs_kb} threshold={0.55} />
          <SignalBar label="Complexity (K)" value={trace.signals.complexity_score} threshold={0.68} />
        </div>
      </div>

      {/* Card 2: Budget Envelope */}
      <div className="rounded-[12px] border border-[#262932] bg-[#181a1f] p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-[14px] font-semibold text-[#f5f6f8]">Budget Envelope</h3>
          <span className="font-mono-tabular rounded-full border border-[#262932] bg-[#21242b] px-2.5 py-0.5 text-[11px] text-[#638cff]">
            {trace.band}
          </span>
        </div>

        <dl className="mt-3 grid grid-cols-2 gap-y-2 text-[12px]">
          <dt className="text-[#828794]">Plan</dt>
          <dd className="font-mono-tabular text-right text-[#f5f6f8]">{trace.plan}</dd>
          <dt className="text-[#828794]">Reasoning Effort</dt>
          <dd className="font-mono-tabular text-right text-[#f5f6f8]">{trace.budget.reasoning_effort}</dd>
          <dt className="text-[#828794]">Token Cap</dt>
          <dd className="font-mono-tabular text-right text-[#f5f6f8]">{trace.budget.max_completion_tokens}</dd>
          <dt className="text-[#828794]">Image Profile</dt>
          <dd className="font-mono-tabular text-right text-[#f5f6f8]">{trace.image_profile}</dd>
        </dl>

        <div className="mt-3">
          <div className="flex justify-between text-[11px] text-[#828794]">
            <span>SLA Budget (2000 ms)</span>
            <span className="font-mono-tabular text-[#f5f6f8]">
              {trace.wall_ms.toFixed(0)} / {trace.sla_ms.toFixed(0)} ms
            </span>
          </div>
          <div className="mt-1 h-[6px] w-full overflow-hidden rounded-[4px] bg-[#141518]">
            <div
              className={`h-full rounded-[4px] ${trace.under_sla ? "bg-[#33d17a]" : "bg-[#f5a524]"}`}
              style={{ width: `${Math.min(100, (trace.wall_ms / trace.sla_ms) * 100)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Card 3: Calibrated Confidence & Optimal Stop */}
      <div className="rounded-[12px] border border-[#262932] bg-[#181a1f] p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-[14px] font-semibold text-[#f5f6f8]">Calibrated Confidence</h3>
          <span className="font-mono-tabular text-[15px] font-semibold text-[#33d17a]">
            {trace.confidence.calibrated.toFixed(3)}
          </span>
        </div>

        <div className="relative mt-2.5 h-[8px] w-full overflow-hidden rounded-[4px] bg-[#141518]">
          <div
            className={`h-full rounded-[4px] ${
              trace.confidence.calibrated >= trace.confidence.threshold ? "bg-[#33d17a]" : "bg-[#f5a524]"
            }`}
            style={{ width: `${Math.min(100, trace.confidence.calibrated * 100)}%` }}
          />
          <span
            title={`Acceptance threshold tau=${trace.confidence.threshold}`}
            className="absolute inset-y-0 border-r-2 border-white/70"
            style={{ left: `${trace.confidence.threshold * 100}%` }}
          />
        </div>

        <div className="mt-2 flex items-center justify-between text-[11px] text-[#828794]">
          <span>tau(R) = {trace.confidence.threshold.toFixed(3)}</span>
          <span className="font-mono-tabular truncate text-[#a6aab4]">{trace.stop_reason}</span>
        </div>
      </div>

      {/* Card 4: Latency Waterfall & Dual Cost Ledger */}
      <div className="rounded-[12px] border border-[#262932] bg-[#181a1f] p-4">
        <h3 className="text-[14px] font-semibold text-[#f5f6f8]">Latency & Dual Cost</h3>

        <div className="mt-2.5 flex h-[8px] w-full overflow-hidden rounded-[4px] bg-[#141518]">
          <div
            title={`Prompt Guard: ${trace.security.latency_ms} ms`}
            className="bg-[#38bdf8]"
            style={{ width: `${(trace.security.latency_ms / totalCallMs) * 100}%` }}
          />
          {trace.calls.map((c, idx) => (
            <div
              key={idx}
              title={`${c.provider} ${c.model}: ${c.wall_ms} ms`}
              className={
                c.provider === "cloudflare"
                  ? "bg-[#638cff]"
                  : c.provider === "tavily"
                  ? "bg-[#f5a524]"
                  : "bg-[#33d17a]"
              }
              style={{ width: `${(c.wall_ms / totalCallMs) * 100}%` }}
            />
          ))}
        </div>

        <dl className="mt-3 grid grid-cols-2 gap-y-1.5 text-[12px]">
          <dt className="text-[#828794]">Actual Free-Tier USD</dt>
          <dd className="font-mono-tabular text-right text-[#33d17a]">${trace.cost.actual_usd.toFixed(4)}</dd>
          <dt className="text-[#828794]">Equiv. LLM Compute</dt>
          <dd className="font-mono-tabular text-right text-[#f5f6f8]">${trace.cost.llm_usd.toFixed(6)}</dd>
          <dt className="text-[#828794]">Equiv. Router + Web</dt>
          <dd className="font-mono-tabular text-right text-[#f5f6f8]">
            ${(trace.cost.router_usd + trace.cost.search_usd).toFixed(5)}
          </dd>
          <dt className="text-[#828794]">Tokens (Reasoning)</dt>
          <dd className="font-mono-tabular text-right text-[#f5f6f8]">
            {trace.total_tokens} ({trace.reasoning_tokens})
          </dd>
          {trace.image_raw_kb > 0 && (
            <>
              <dt className="text-[#828794]">Image KB Saved</dt>
              <dd className="font-mono-tabular text-right text-[#33d17a]">
                {trace.image_kb_saved} KB ({trace.image_sent_kb} sent)
              </dd>
            </>
          )}
        </dl>
      </div>
    </aside>
  );
}

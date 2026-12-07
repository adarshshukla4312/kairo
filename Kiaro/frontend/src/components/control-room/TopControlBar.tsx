import { Clock, Cpu, Flask, Scales, SlidersHorizontal } from "@phosphor-icons/react";
import type { HealthStatus, PolicyMode } from "../../types/kairo";

export type ControlRoomTab = "chat" | "compare" | "benchmarks";

interface TopControlBarProps {
  activeTab: ControlRoomTab;
  onTabChange: (tab: ControlRoomTab) => void;
  policyMode: PolicyMode;
  onPolicyChange: (mode: PolicyMode) => void;
  health: HealthStatus | null;
  onOpenTraces: () => void;
  showTelemetryToggle?: boolean;
  telemetryOpen?: boolean;
  onToggleTelemetry?: () => void;
}

export function TopControlBar({
  activeTab,
  onTabChange,
  policyMode,
  onPolicyChange,
  health,
  onOpenTraces,
  showTelemetryToggle,
  telemetryOpen,
  onToggleTelemetry,
}: TopControlBarProps) {
  const dots: Array<{ label: string; ok: boolean; tip: string }> = [
    {
      label: "ONNX",
      ok: Boolean(health?.onnx_gates_loaded),
      tip: health?.onnx_gates_loaded ? "Local INT8 Simple & Web Gates ready (~19 ms)" : "ONNX gates unavailable",
    },
    {
      label: "Clef",
      ok: Boolean(health?.providers?.cloudflare),
      tip: health?.providers?.cloudflare ? "Cloudflare Clef-Omni 7-signal router" : "Clef fallback active",
    },
    {
      label: "Groq",
      ok: Boolean(health?.providers?.groq),
      tip: `Groq LPU (${health?.ewma_ms?.["qwen/qwen3.8-27b:none"]?.ms ?? 250} ms EWMA)`,
    },
    {
      label: "OR",
      ok: Boolean(health?.providers?.openrouter),
      tip: `OpenRouter Cross-Provider (${health?.ewma_ms?.["deepseek/deepseek-v4.1-flash-1017:none"]?.ms ?? 920} ms EWMA)`,
    },
  ];

  const tabs: Array<{ id: ControlRoomTab; label: string; icon: typeof Cpu }> = [
    { id: "chat", label: "Agent Chat", icon: Cpu },
    { id: "compare", label: "Compare", icon: Scales },
    { id: "benchmarks", label: "Benchmarks", icon: Flask },
  ];

  return (
    <header className="flex h-[56px] shrink-0 items-center justify-between border-b border-[#262932] bg-[#0f0f0f] px-4 lg:px-5">
      {/* Left: KAIRO lockup + live provider dots */}
      <div className="flex items-center gap-4">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onTabChange("chat");
          }}
          className="flex items-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#638cff]"
        >
          <img src="/brand/kairo-lockup-dark.svg" alt="KAIRO" className="h-[22px] w-auto" />
        </a>

        <div className="hidden items-center gap-2.5 border-l border-[#262932] pl-3.5 sm:flex">
          {dots.map((d) => (
            <span
              key={d.label}
              title={d.tip}
              className="font-mono-tabular inline-flex items-center gap-1.5 text-[11px] text-[#828794]"
            >
              <span
                className={`h-[6px] w-[6px] rounded-full ${
                  d.ok ? "bg-[#33d17a]" : "bg-[#f5a524]"
                }`}
              />
              {d.label}
            </span>
          ))}
        </div>
      </div>

      {/* Center: 3-view segmented navigation */}
      <nav
        aria-label="Primary views"
        className="flex h-[36px] items-center rounded-[8px] border border-[#1c1e24] bg-[#141518] p-[3px]"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-label={tab.label}
              onClick={() => onTabChange(tab.id)}
              className={`inline-flex h-[28px] items-center gap-1.5 rounded-[6px] px-3 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#638cff] ${
                active
                  ? "bg-[#21242b] text-[#f5f6f8]"
                  : "text-[#828794] hover:text-[#f5f6f8]"
              }`}
            >
              <Icon size={15} weight={active ? "duotone" : "regular"} className={active ? "text-[#638cff]" : ""} />
              <span className="hidden sm:inline">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Right: Policy Mode + Traces Drawer + Responsive Telemetry toggle */}
      <div className="flex items-center gap-2">
        <div className="hidden items-center gap-1 rounded-[8px] border border-[#262932] bg-[#141518] px-2.5 py-1 md:flex">
          <SlidersHorizontal size={14} className="text-[#828794]" />
          <select
            aria-label="Routing policy mode"
            value={policyMode}
            onChange={(e) => onPolicyChange(e.target.value as PolicyMode)}
            className="bg-transparent text-[12.5px] font-medium text-[#f5f6f8] focus:outline-none"
          >
            <option value="auto" className="bg-[#181a1f]">Auto</option>
            <option value="eco" className="bg-[#181a1f]">Eco</option>
            <option value="high_assurance" className="bg-[#181a1f]">High Assurance</option>
          </select>
        </div>

        <button
          type="button"
          aria-label="Trace history"
          onClick={onOpenTraces}
          className="inline-flex h-[34px] items-center gap-1.5 rounded-[8px] border border-[#262932] bg-[#21242b] px-3 text-[13px] font-medium text-[#f5f6f8] transition-colors hover:border-[#363b47] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#638cff]"
        >
          <Clock size={15} />
          <span className="hidden sm:inline">Traces</span>
        </button>

        {showTelemetryToggle && onToggleTelemetry && (
          <button
            type="button"
            onClick={onToggleTelemetry}
            className={`inline-flex h-[34px] items-center rounded-[8px] border px-3 text-[13px] font-medium xl:hidden ${
              telemetryOpen
                ? "border-[#638cff] bg-[#181a1f] text-[#638cff]"
                : "border-[#262932] bg-[#21242b] text-[#f5f6f8]"
            }`}
          >
            Inspector
          </button>
        )}
      </div>
    </header>
  );
}

import { Clock, SlidersHorizontal } from "@phosphor-icons/react";
import type { HealthStatus, PolicyMode } from "../../types/kairo";

export type ControlRoomTab = "chat" | "compare" | "benchmarks";

interface TopControlBarProps {
  activeTab: ControlRoomTab;
  onTabChange: (tab: ControlRoomTab) => void;
  policyMode: PolicyMode;
  onPolicyChange: (mode: PolicyMode) => void;
  health: HealthStatus | null;
  onOpenTraces: () => void;
}

export function TopControlBar({
  activeTab,
  onTabChange,
  policyMode,
  onPolicyChange,
  health,
  onOpenTraces,
}: TopControlBarProps) {
  const allReady = Boolean(
    health?.onnx_gates_loaded &&
      health?.providers?.groq &&
      health?.providers?.cloudflare
  );

  const healthTooltip = health
    ? [
        `Local Gates: ${health.onnx_gates_loaded ? "Ready" : "Unavailable"}`,
        `Intent Router: ${health.providers?.cloudflare ? "Ready" : "Fallback"}`,
        `Fast Inference: ${health.providers?.groq ? "Ready" : "Offline"}`,
        `Cross-Provider: ${health.providers?.openrouter ? "Ready" : "Offline"}`,
      ].join(" · ")
    : "Checking engine status...";

  const tabs: Array<{ id: ControlRoomTab; label: string }> = [
    { id: "chat", label: "Chat" },
    { id: "compare", label: "Compare" },
    { id: "benchmarks", label: "Benchmarks" },
  ];

  return (
    <header className="flex h-[52px] shrink-0 items-center justify-between border-b border-[#1c1e24] bg-[#0f0f0f] px-4 lg:px-6">
      {/* Left: KAIRO lockup + single quiet status dot */}
      <div className="flex items-center gap-3">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onTabChange("chat");
          }}
          className="flex items-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#638cff]"
        >
          <img src="/brand/kairo-lockup-dark.svg" alt="KAIRO" className="h-[20px] w-auto" />
        </a>

        <span
          title={healthTooltip}
          aria-label={allReady ? "All systems online" : "Degraded"}
          className={`h-[6px] w-[6px] rounded-full ${
            allReady ? "bg-[#33d17a]" : "bg-[#f5a524]"
          }`}
        />
      </div>

      {/* Center: Borderless text navigation with subtle active bottom hairline */}
      <nav aria-label="Primary views" className="flex h-full items-center gap-5 sm:gap-7">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-label={tab.label}
              onClick={() => onTabChange(tab.id)}
              className={`relative flex h-full items-center text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#638cff] ${
                active ? "text-[#f5f6f8]" : "text-[#828794] hover:text-[#f5f6f8]"
              }`}
            >
              {tab.label}
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[1.5px] bg-[#638cff]"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Right: Ghost policy selector + ghost History trigger */}
      <div className="flex items-center gap-1">
        <label className="hidden items-center gap-1.5 rounded-[6px] px-2.5 py-1.5 text-[12.5px] text-[#828794] transition-colors hover:bg-white/[0.04] hover:text-[#f5f6f8] md:inline-flex">
          <SlidersHorizontal size={14} />
          <select
            aria-label="Routing policy mode"
            value={policyMode}
            onChange={(e) => onPolicyChange(e.target.value as PolicyMode)}
            className="cursor-pointer bg-transparent font-medium text-[#a6aab4] focus:outline-none"
          >
            <option value="auto" className="bg-[#181a1f] text-[#f5f6f8]">Balanced</option>
            <option value="eco" className="bg-[#181a1f] text-[#f5f6f8]">Eco</option>
            <option value="high_assurance" className="bg-[#181a1f] text-[#f5f6f8]">Max Safety</option>
          </select>
        </label>

        <button
          type="button"
          aria-label="History"
          onClick={onOpenTraces}
          className="inline-flex h-[32px] items-center gap-1.5 rounded-[6px] px-2.5 text-[12.5px] font-medium text-[#828794] transition-colors hover:bg-white/[0.04] hover:text-[#f5f6f8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#638cff]"
        >
          <Clock size={14} />
          <span className="hidden sm:inline">History</span>
        </button>
      </div>
    </header>
  );
}

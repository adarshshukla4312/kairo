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

  const tabs: Array<{ id: ControlRoomTab; label: string; icon: typeof Cpu }> = [
    { id: "chat", label: "Chat", icon: Cpu },
    { id: "compare", label: "Compare", icon: Scales },
    { id: "benchmarks", label: "Benchmarks", icon: Flask },
  ];

  return (
    <header className="flex h-[56px] shrink-0 items-center justify-between border-b border-[#262932] bg-[#0f0f0f] px-4 lg:px-6">
      {/* Left: KAIRO lockup + single clean Online indicator */}
      <div className="flex items-center gap-3.5">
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

        <span
          title={healthTooltip}
          className="hidden items-center gap-1.5 rounded-full border border-[#262932] bg-[#141518] px-2.5 py-0.5 text-[11.5px] text-[#a6aab4] sm:inline-flex"
        >
          <span
            className={`h-[6px] w-[6px] rounded-full ${
              allReady ? "bg-[#33d17a]" : "bg-[#f5a524]"
            }`}
          />
          {allReady ? "Online" : "Degraded"}
        </span>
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

      {/* Right: Friendly Policy Mode + Conversation History */}
      <div className="flex items-center gap-2">
        <div className="hidden items-center gap-1.5 rounded-[8px] border border-[#262932] bg-[#141518] px-2.5 py-1 md:flex">
          <SlidersHorizontal size={14} className="text-[#828794]" />
          <select
            aria-label="Routing policy mode"
            value={policyMode}
            onChange={(e) => onPolicyChange(e.target.value as PolicyMode)}
            className="bg-transparent text-[12.5px] font-medium text-[#f5f6f8] focus:outline-none"
          >
            <option value="auto" className="bg-[#181a1f]">Balanced</option>
            <option value="eco" className="bg-[#181a1f]">Eco</option>
            <option value="high_assurance" className="bg-[#181a1f]">Max Safety</option>
          </select>
        </div>

        <button
          type="button"
          aria-label="History"
          onClick={onOpenTraces}
          className="inline-flex h-[34px] items-center gap-1.5 rounded-[8px] border border-[#262932] bg-[#181a1f] px-3 text-[13px] font-medium text-[#a6aab4] transition-colors hover:border-[#363b47] hover:text-[#f5f6f8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#638cff]"
        >
          <Clock size={15} />
          <span className="hidden sm:inline">History</span>
        </button>
      </div>
    </header>
  );
}

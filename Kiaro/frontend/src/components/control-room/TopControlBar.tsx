import { ChartBar, ChatCircleText, Clock, Scales } from "@phosphor-icons/react";

export type ControlRoomTab = "chat" | "compare" | "benchmarks";

interface TopControlBarProps {
  activeTab: ControlRoomTab;
  onTabChange: (tab: ControlRoomTab) => void;
  onOpenTraces: () => void;
}

export function TopControlBar({
  activeTab,
  onTabChange,
  onOpenTraces,
}: TopControlBarProps) {
  const tabs: Array<{
    id: ControlRoomTab;
    label: string;
    Icon: typeof ChatCircleText;
  }> = [
    { id: "chat", label: "Chat", Icon: ChatCircleText },
    { id: "compare", label: "Compare", Icon: Scales },
    { id: "benchmarks", label: "Benchmarks", Icon: ChartBar },
  ];

  return (
    <header className="flex h-[56px] shrink-0 items-center justify-between border-b border-[#1c1e24] bg-[#0f0f0f]/80 px-4 backdrop-blur-md lg:px-6">
      {/* Left: Enlarged KAIRO lockup */}
      <div className="flex items-center">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onTabChange("chat");
          }}
          className="flex items-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#638cff]"
        >
          <img src="/brand/kairo-lockup-dark.svg" alt="KAIRO" className="h-[28px] w-auto" />
        </a>
      </div>

      {/* Center: Navigation with Phosphor icons + active bottom hairline */}
      <nav aria-label="Primary views" className="flex h-full items-center gap-5 sm:gap-7">
        {tabs.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              aria-label={label}
              onClick={() => onTabChange(id)}
              className={`relative flex h-full items-center gap-1.5 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#638cff] ${
                active ? "text-[#f5f6f8]" : "text-[#828794] hover:text-[#f5f6f8]"
              }`}
            >
              <Icon size={15} weight={active ? "fill" : "regular"} />
              <span>{label}</span>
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

      {/* Right: Session History trigger */}
      <div className="flex items-center">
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

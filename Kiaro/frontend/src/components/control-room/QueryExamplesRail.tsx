import { CaretDown } from "@phosphor-icons/react";
import { TEST_QUERY_PRESETS, type PromptSuggestionItem, type PromptTier } from "./ConversationStream";

interface QueryExamplesRailProps {
  activeTier?: PromptTier | null;
  collapsed?: boolean;
  disabled?: boolean;
  onToggleCollapse?: () => void;
  onSelectPreset: (item: PromptSuggestionItem) => void;
}

/**
 * Floating compact monochrome/cobalt sticky card shown on the left during active chat.
 * Displays all KAIRO test query types and their execution flow, with a Hide/Show toggle.
 */
export function QueryExamplesRail({
  activeTier = null,
  collapsed = false,
  disabled = false,
  onToggleCollapse,
  onSelectPreset,
}: QueryExamplesRailProps) {
  if (collapsed) {
    return (
      <aside aria-label="Show test queries sidebar" className="hidden shrink-0 pl-5 pt-6 lg:block">
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-expanded={false}
          title="Show Test Queries sidebar"
          className="font-mono-tabular sticky top-6 inline-flex items-center gap-2 rounded-[8px] border border-white/45 bg-[#0b0c0f]/95 px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#d2d6df] transition-colors hover:border-white/80 hover:text-[#f5f6f8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#638cff]"
        >
          <span>Test Queries</span>
          <CaretDown size={12} aria-hidden="true" className="-rotate-90 text-[#8a8f9c]" />
        </button>
      </aside>
    );
  }

  return (
    <aside aria-label="Test these types of queries" className="hidden shrink-0 pl-5 pt-6 lg:block">
      <div className="sticky top-6 max-h-[calc(100dvh-96px)] w-[248px] overflow-y-auto rounded-[10px] border-[1.5px] border-white/80 bg-[#0b0c0f]/95 p-3.5 backdrop-blur-sm">
        <div className="flex items-center justify-between gap-2 px-2">
          <p className="font-mono-tabular text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8a8f9c]">
            Test Queries
          </p>
          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-expanded={true}
              aria-label="Hide sidebar"
              title="Hide sidebar"
              className="font-mono-tabular inline-flex items-center gap-1 rounded-[5px] px-1.5 py-0.5 text-[10.5px] font-medium uppercase tracking-[0.08em] text-[#8a8f9c] transition-colors hover:bg-white/[0.07] hover:text-[#f5f6f8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#638cff]"
            >
              <CaretDown size={11} aria-hidden="true" className="rotate-90" />
              <span>Hide</span>
            </button>
          )}
        </div>

        <div className="mt-2.5 flex flex-col gap-1">
          {TEST_QUERY_PRESETS.map((item, idx) => {
            const num = String(idx + 1).padStart(2, "0");
            const isActive = activeTier === item.tier;
            return (
              <button
                key={item.tier}
                type="button"
                disabled={disabled}
                onClick={() => onSelectPreset(item)}
                className={`group flex w-full flex-col rounded-[6px] px-2.5 py-1.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#638cff] disabled:cursor-not-allowed disabled:opacity-50 ${
                  isActive
                    ? "bg-[#4f86f7] text-[#090a0e]"
                    : "text-[#9ca3af] hover:bg-white/[0.06] hover:text-[#f5f6f8]"
                }`}
              >
                <div className="font-mono-tabular flex items-center gap-2.5 text-[12px] font-semibold tracking-[0.06em]">
                  <span className={isActive ? "text-[#090a0e]" : "text-[#6b7280] group-hover:text-[#a6aab4]"}>
                    {num}
                  </span>
                  <span className="uppercase">{item.tier}</span>
                </div>
                <span
                  className={`font-mono-tabular mt-0.5 pl-[24px] text-[10px] leading-snug ${
                    isActive ? "font-medium text-[#090a0e]/85" : "text-[#6b7280] group-hover:text-[#a6aab4]"
                  }`}
                >
                  {item.pipeline}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
}

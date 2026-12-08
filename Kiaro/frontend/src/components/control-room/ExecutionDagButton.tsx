import { GitBranch } from "@phosphor-icons/react";

interface ExecutionDagButtonProps {
  active?: boolean;
  onClick: () => void;
  label?: string;
}

/**
 * Tactile dark-pill Execution DAG trigger matching the clean matte-dark + crisp-rim reference.
 */
export function ExecutionDagButton({
  active = false,
  onClick,
  label = "Execution DAG",
}: ExecutionDagButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex h-[34px] items-center gap-2 rounded-full border px-4 text-[13px] font-medium tracking-[-0.01em] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#638cff] ${
        active
          ? "border-white/55 bg-[#202229] text-[#ffffff]"
          : "border-white/22 bg-[#141414] text-[#f5f6f8] hover:border-white/40 hover:bg-[#1c1d22]"
      }`}
    >
      <span>{label}</span>
      <GitBranch size={15} weight="regular" className="shrink-0" />
    </button>
  );
}

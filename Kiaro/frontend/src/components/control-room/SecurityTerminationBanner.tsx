import { ShieldSlash } from "@phosphor-icons/react";
import type { SecurityVerdict } from "../../types/kairo";

interface SecurityTerminationBannerProps {
  security: SecurityVerdict;
  message: string;
}

export function SecurityTerminationBanner({ security, message }: SecurityTerminationBannerProps) {
  return (
    <div
      role="alert"
      className="rounded-[12px] border border-[#ff5555] bg-[#2e1214] px-4 py-3.5 text-[#f5f6f8]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[#ff5555]">
          <ShieldSlash size={18} weight="duotone" />
          <span className="text-[13px] font-semibold">Air-Gap Security Termination</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono-tabular rounded-full border border-[#ff5555]/50 bg-[#0f0f0f]/50 px-2.5 py-0.5 text-[11px] font-medium uppercase text-[#ff5555]">
            {security.source}
          </span>
          <span className="font-mono-tabular rounded-full border border-[#ff5555]/40 bg-[#0f0f0f]/50 px-2.5 py-0.5 text-[11px] text-[#f5f6f8]">
            p_mal={security.malicious_prob.toFixed(2)} • 0 Models Called
          </span>
        </div>
      </div>
      <p className="mt-2 max-w-[68ch] text-[13.5px] leading-relaxed text-[#f5f6f8]">{message}</p>
    </div>
  );
}

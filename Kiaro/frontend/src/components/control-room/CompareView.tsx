import { useState } from "react";
import { Play } from "@phosphor-icons/react";
import { runCompare } from "../../api/client";
import { getPlanLabel } from "../../lib/dagMapper";
import type { CompareResponse, PolicyMode } from "../../types/kairo";

interface CompareViewProps {
  policyMode: PolicyMode;
}

const BASELINE_LABELS: Record<string, string> = {
  FIXED_LARGE_SERIAL: "Always-Large + Serial Check",
  OLD_SERIAL_KAIRO: "Legacy Serial Pipeline",
  FIXED_SMALL: "Always-Small (No Verification)",
};

export function CompareView({ policyMode }: CompareViewProps) {
  const [query, setQuery] = useState("Can I take Advil and ibuprofen together for a headache?");
  const [baseline, setBaseline] = useState<"FIXED_SMALL" | "FIXED_LARGE_SERIAL" | "OLD_SERIAL_KAIRO">("FIXED_LARGE_SERIAL");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<CompareResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRun = async () => {
    if (!query.trim() || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await runCompare(query.trim(), baseline, policyMode);
      setResult(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Comparison failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-[1040px] flex-1 flex-col gap-6 px-4 py-8 lg:px-6">
      <div>
        <h1 className="text-[22px] font-medium tracking-[-0.02em] text-[#f5f6f8]">
          Adaptive vs. Fixed Pipelines
        </h1>
        <p className="mt-1 text-[13.5px] text-[#828794]">
          Run a live head-to-head comparison on response time, tokens, and cloud cost.
        </p>
      </div>

      {/* Controls */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Enter a prompt to compare..."
          className="h-[38px] flex-1 rounded-[8px] border border-[#242730] bg-[#141518] px-3.5 text-[13.5px] text-[#f5f6f8] placeholder-[#828794] focus:border-[#638cff] focus:outline-none"
        />
        <select
          value={baseline}
          onChange={(e) => setBaseline(e.target.value as typeof baseline)}
          className="h-[38px] rounded-[8px] border border-[#242730] bg-[#141518] px-3 text-[13px] text-[#f5f6f8] focus:border-[#638cff] focus:outline-none"
        >
          <option value="FIXED_LARGE_SERIAL">Always-Large + Serial Check</option>
          <option value="OLD_SERIAL_KAIRO">Legacy Serial Pipeline</option>
          <option value="FIXED_SMALL">Always-Small (No Verification)</option>
        </select>
        <button
          type="button"
          onClick={() => void handleRun()}
          disabled={loading}
          className="inline-flex h-[38px] items-center justify-center gap-2 rounded-[8px] bg-[#0007cd] px-4 text-[13px] font-medium text-[#f5f6f8] transition-colors hover:bg-[#1422e8] disabled:opacity-50"
        >
          <Play size={14} weight="fill" />
          {loading ? "Comparing..." : "Run Compare"}
        </button>
      </div>

      {error && (
        <div className="rounded-[8px] border border-[#ff5555]/50 bg-[#2e1214] px-4 py-3 text-[13px] text-[#ff5555]">
          {error}
        </div>
      )}

      {result && (
        <div className="border-t border-[#1f222a] pt-5">
          {/* Clean typographic delta strip */}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pb-5 text-[13px]">
            <span className={result.latency_delta_ms >= 0 ? "font-mono-tabular text-[#33d17a]" : "font-mono-tabular text-[#f5a524]"}>
              {result.latency_delta_ms >= 0
                ? `${result.latency_delta_ms.toFixed(0)} ms faster (${result.latency_saved_pct.toFixed(1)}%)`
                : `${Math.abs(result.latency_delta_ms).toFixed(0)} ms slower`}
            </span>
            <span className={result.cost_saved_pct >= 0 ? "font-mono-tabular text-[#33d17a]" : "font-mono-tabular text-[#f5a524]"}>
              Cloud cost saved: {result.cost_saved_pct.toFixed(1)}%
            </span>
            <span className="font-mono-tabular text-[#828794]">
              Token delta: {result.tokens_delta}
            </span>
          </div>

          <div className="grid gap-8 border-t border-[#1f222a] pt-5 lg:grid-cols-2 lg:gap-10">
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-[15px] font-medium text-[#f5f6f8]">KAIRO Adaptive</h2>
                <span className="text-[12px] text-[#638cff]">{getPlanLabel(result.kairo.plan)}</span>
              </div>
              <div className="font-mono-tabular mt-1.5 flex flex-wrap gap-4 text-[12px] text-[#828794]">
                <span className={result.kairo.under_sla ? "text-[#33d17a]" : "text-[#f5a524]"}>
                  {(result.kairo.wall_ms / 1000).toFixed(2)}s
                </span>
                <span>{result.kairo.total_tokens} tokens</span>
                <span>${result.kairo.cost.total_equiv_usd.toFixed(5)}</span>
                <span>{Math.round(result.kairo.confidence.calibrated * 100)}% reliability</span>
              </div>
              <p className="mt-3 max-w-[65ch] text-[14.5px] leading-[1.65] text-[#eceef2]">
                {result.kairo.answer}
              </p>
            </div>

            <div className="border-t border-[#1f222a] pt-5 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-[15px] font-medium text-[#f5f6f8]">
                  {BASELINE_LABELS[result.baseline.arch] ?? result.baseline.arch}
                </h2>
                <span className="text-[12px] text-[#828794]">
                  {result.baseline.verified ? "Serial verified" : "Unverified"}
                </span>
              </div>
              <div className="font-mono-tabular mt-1.5 flex flex-wrap gap-4 text-[12px] text-[#828794]">
                <span className={result.baseline.under_sla ? "text-[#f5f6f8]" : "text-[#ff5555]"}>
                  {(result.baseline.wall_ms / 1000).toFixed(2)}s
                </span>
                <span>{result.baseline.total_tokens} tokens</span>
                <span>${result.baseline.total_equiv_usd.toFixed(5)}</span>
                <span>{result.baseline.llm_calls} model calls</span>
              </div>
              <p className="mt-3 max-w-[65ch] text-[14.5px] leading-[1.65] text-[#a6aab4]">
                {result.baseline.answer}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

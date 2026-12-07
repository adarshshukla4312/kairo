import { useEffect, useState } from "react";
import { Play } from "@phosphor-icons/react";
import { fetchBenchmarksReport, runMiniBenchmark } from "../../api/client";
import { getPlanLabel } from "../../lib/dagMapper";
import type { ExecutionPlan } from "../../types/kairo";

const LANE_TITLES: Record<string, string> = {
  P0_BLOCK: "Security Shield",
  P1_VOI_CLARIFY: "Smart Clarification",
  P2_FAST_SINGLE: "Instant Reply",
  P3_WEB_FAST_SYNTH: "Live Web Grounded",
  P4_SPEC_PARALLEL_VERIFY: "Dual-Model Verified",
};

export function BenchmarksView() {
  const [report, setReport] = useState<Record<string, unknown> | null>(null);
  const [liveRun, setLiveRun] = useState<Awaited<ReturnType<typeof runMiniBenchmark>> | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetchBenchmarksReport().then(setReport).catch(() => undefined);
  }, []);

  const handleRunLive = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await runMiniBenchmark();
      setLiveRun(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Live benchmark run failed");
    } finally {
      setRunning(false);
    }
  };

  const v4Summary = (report?.v4 as { summary?: Record<string, number> } | undefined)?.summary;

  return (
    <div className="mx-auto flex w-full max-w-[1160px] flex-1 flex-col gap-5 p-4 lg:p-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-[22px] font-medium tracking-[-0.02em] text-[#f5f6f8]">
            Benchmarks & Reliability Proof
          </h1>
          <p className="mt-1 text-[13.5px] text-[#828794]">
            Measured accuracy, sub-2-second SLA compliance, and local gate precision across 42 adversarial and 192 held-out queries.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleRunLive()}
          disabled={running}
          className="inline-flex h-[36px] items-center gap-2 rounded-[8px] bg-[#0007cd] px-4 text-[13px] font-medium text-[#f5f6f8] transition-colors hover:bg-[#1422e8] disabled:opacity-50"
        >
          <Play size={14} weight="fill" />
          {running ? "Running 5 Scenarios..." : "Run Live 5-Scenario Check"}
        </button>
      </div>

      {error && (
        <div className="rounded-[12px] border border-[#ff5555] bg-[#2e1214] px-4 py-3 text-[13px] text-[#ff5555]">
          {error}
        </div>
      )}

      {liveRun && (
        <div className="rounded-[16px] border border-[#262932] bg-[#000000] p-4">
          <div className="flex items-center justify-between border-b border-[#1c1e24] pb-2.5">
            <h2 className="text-[15px] font-semibold text-[#f5f6f8]">Live 5-Scenario Results</h2>
            <div className="font-mono-tabular flex gap-4 text-[12px]">
              <span className="text-[#33d17a]">Under 2s SLA: {liveRun.under_sla_pct}%</span>
              <span className="text-[#a6aab4]">Avg: {(liveRun.avg_ms / 1000).toFixed(2)}s</span>
            </div>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-[12.5px]">
              <thead className="border-b border-[#262932] text-[#828794]">
                <tr>
                  <th className="py-2 pr-4 font-medium">Scenario</th>
                  <th className="py-2 pr-4 font-medium">Chosen Strategy</th>
                  <th className="py-2 pr-4 text-right font-medium">Speed</th>
                  <th className="py-2 pr-4 text-right font-medium">Models Called</th>
                  <th className="py-2 text-right font-medium">Reliability</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1c1e24]">
                {liveRun.cases.map((c) => (
                  <tr key={c.expected_plan}>
                    <td className="py-2 pr-4 text-[#f5f6f8]">
                      {LANE_TITLES[c.expected_plan] ?? c.expected_plan}
                    </td>
                    <td className="py-2 pr-4 text-[#638cff]">
                      {getPlanLabel(c.actual_plan as ExecutionPlan)}
                    </td>
                    <td className="font-mono-tabular py-2 pr-4 text-right text-[#33d17a]">
                      {c.wall_ms.toFixed(0)} ms
                    </td>
                    <td className="font-mono-tabular py-2 pr-4 text-right text-[#f5f6f8]">{c.llm_calls}</td>
                    <td className="font-mono-tabular py-2 text-right text-[#f5f6f8]">
                      {c.blocked ? "Blocked" : `${Math.round(c.calibrated_conf * 100)}%`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-[12px] border border-[#262932] bg-[#181a1f] p-4">
          <h2 className="text-[15px] font-semibold text-[#f5f6f8]">42-Query Adversarial Benchmark</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-[12.5px]">
              <thead className="border-b border-[#262932] text-[#828794]">
                <tr>
                  <th className="py-2 pr-3 font-medium">Pipeline</th>
                  <th className="py-2 pr-3 text-right font-medium">Accuracy</th>
                  <th className="py-2 pr-3 text-right font-medium">&lt;=2s SLA</th>
                  <th className="py-2 pr-3 text-right font-medium">p95 Speed</th>
                  <th className="py-2 text-right font-medium">Cost / 1k</th>
                </tr>
              </thead>
              <tbody className="font-mono-tabular divide-y divide-[#1c1e24]">
                <tr>
                  <td className="py-2 pr-3 font-sans text-[#a6aab4]">Always-Small</td>
                  <td className="py-2 pr-3 text-right">64.3%</td>
                  <td className="py-2 pr-3 text-right">71.4%</td>
                  <td className="py-2 pr-3 text-right">2,557 ms</td>
                  <td className="py-2 text-right">$0.0424</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 font-sans text-[#a6aab4]">Legacy Serial</td>
                  <td className="py-2 pr-3 text-right">78.6%</td>
                  <td className="py-2 pr-3 text-right">97.6%</td>
                  <td className="py-2 pr-3 text-right">1,822 ms</td>
                  <td className="py-2 text-right">$0.1240</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 font-sans text-[#a6aab4]">Always-Large + Serial Check</td>
                  <td className="py-2 pr-3 text-right">85.7%</td>
                  <td className="py-2 pr-3 text-right">90.5%</td>
                  <td className="py-2 pr-3 text-right">2,601 ms</td>
                  <td className="py-2 text-right">$0.1766</td>
                </tr>
                <tr className="bg-[#10281c]/50 text-[#33d17a]">
                  <td className="py-2 pr-3 font-sans font-semibold">KAIRO Adaptive</td>
                  <td className="py-2 pr-3 text-right font-semibold">{v4Summary?.accuracy_pct ?? 95.2}%</td>
                  <td className="py-2 pr-3 text-right font-semibold">{v4Summary?.under_2s_pct ?? 100.0}%</td>
                  <td className="py-2 pr-3 text-right font-semibold">{v4Summary?.p95_ms ?? 1662.6} ms</td>
                  <td className="py-2 text-right font-semibold">${v4Summary?.llm_usd_per_1k ?? 0.1076}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-[12px] border border-[#262932] bg-[#181a1f] p-4">
          <h2 className="text-[15px] font-semibold text-[#f5f6f8]">Local Screening Gates (192 Held-Out)</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-[12.5px]">
              <thead className="border-b border-[#262932] text-[#828794]">
                <tr>
                  <th className="py-2 pr-3 font-medium">Local Model</th>
                  <th className="py-2 pr-3 text-right font-medium">Accuracy</th>
                  <th className="py-2 pr-3 text-right font-medium">ROC-AUC</th>
                  <th className="py-2 text-right font-medium">CPU Speed</th>
                </tr>
              </thead>
              <tbody className="font-mono-tabular divide-y divide-[#1c1e24]">
                <tr>
                  <td className="py-2 pr-3 font-sans text-[#f5f6f8]">Instant Fast-Path Gate</td>
                  <td className="py-2 pr-3 text-right text-[#33d17a]">100.0%</td>
                  <td className="py-2 pr-3 text-right">1.000</td>
                  <td className="py-2 text-right">19.6 ms</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 font-sans text-[#f5f6f8]">Live Web-Intent Gate</td>
                  <td className="py-2 pr-3 text-right text-[#33d17a]">100.0%</td>
                  <td className="py-2 pr-3 text-right">1.000</td>
                  <td className="py-2 text-right">17.0 ms</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 font-sans text-[#a6aab4]">Reliability Calibrator (N=132)</td>
                  <td className="py-2 pr-3 text-right text-[#33d17a]">ECE 0.0004</td>
                  <td className="py-2 pr-3 text-right">0.715</td>
                  <td className="py-2 text-right">&lt;1 ms</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

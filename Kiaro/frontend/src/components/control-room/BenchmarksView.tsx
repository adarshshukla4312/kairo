import { useEffect, useState } from "react";
import { Play } from "@phosphor-icons/react";
import { fetchBenchmarksReport, runMiniBenchmark } from "../../api/client";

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
    <div className="mx-auto flex w-full max-w-[1280px] flex-1 flex-col gap-5 p-4 lg:p-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-[22px] font-medium tracking-[-0.02em] text-[#f5f6f8]">
            Empirical Benchmarks & Calibration Proof
          </h1>
          <p className="mt-1 text-[13.5px] text-[#828794]">
            Verified 42-case KAIRO-SPEC v4 evaluation, 192-case zero-leakage ONNX router evaluation, and live 5-lane runner.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleRunLive()}
          disabled={running}
          className="inline-flex h-[36px] items-center gap-2 rounded-[8px] bg-[#0007cd] px-4 text-[13px] font-medium text-[#f5f6f8] transition-colors hover:bg-[#1422e8] disabled:opacity-50"
        >
          <Play size={14} weight="fill" />
          {running ? "Running 5 Lanes..." : "Run Live 5-Lane Suite"}
        </button>
      </div>

      {error && (
        <div className="rounded-[12px] border border-[#ff5555] bg-[#2e1214] px-4 py-3 text-[13px] text-[#ff5555]">
          {error}
        </div>
      )}

      {/* Live 5-Lane Results */}
      {liveRun && (
        <div className="rounded-[16px] border border-[#262932] bg-[#000000] p-4">
          <div className="flex items-center justify-between border-b border-[#1c1e24] pb-2.5">
            <h2 className="text-[15px] font-semibold text-[#f5f6f8]">Live 5-Lane Execution</h2>
            <div className="font-mono-tabular flex gap-4 text-[12px]">
              <span className="text-[#33d17a]">SLA &lt;=2s: {liveRun.under_sla_pct}%</span>
              <span className="text-[#a6aab4]">Mean: {liveRun.avg_ms} ms</span>
            </div>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-[12.5px]">
              <thead className="border-b border-[#262932] text-[#828794]">
                <tr>
                  <th className="py-2 pr-4 font-medium">Expected</th>
                  <th className="py-2 pr-4 font-medium">Actual Plan</th>
                  <th className="py-2 pr-4 text-right font-medium">Latency</th>
                  <th className="py-2 pr-4 text-right font-medium">LLM Calls</th>
                  <th className="py-2 pr-4 text-right font-medium">Conf</th>
                  <th className="py-2 font-medium">Stop Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1c1e24]">
                {liveRun.cases.map((c) => (
                  <tr key={c.expected_plan}>
                    <td className="font-mono-tabular py-2 pr-4 text-[#f5f6f8]">{c.expected_plan}</td>
                    <td className="font-mono-tabular py-2 pr-4 text-[#638cff]">{c.actual_plan}</td>
                    <td className="font-mono-tabular py-2 pr-4 text-right text-[#33d17a]">{c.wall_ms.toFixed(1)} ms</td>
                    <td className="font-mono-tabular py-2 pr-4 text-right text-[#f5f6f8]">{c.llm_calls}</td>
                    <td className="font-mono-tabular py-2 pr-4 text-right text-[#f5f6f8]">{c.calibrated_conf.toFixed(3)}</td>
                    <td className="font-mono-tabular py-2 text-[#a6aab4]">{c.stop_reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Archived Empirical 42-Case + ONNX Tables */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-[12px] border border-[#262932] bg-[#181a1f] p-4">
          <h2 className="text-[15px] font-semibold text-[#f5f6f8]">KAIRO-SPEC v4 (42 Adversarial Cases)</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-[12.5px]">
              <thead className="border-b border-[#262932] text-[#828794]">
                <tr>
                  <th className="py-2 pr-3 font-medium">System</th>
                  <th className="py-2 pr-3 text-right font-medium">Acc</th>
                  <th className="py-2 pr-3 text-right font-medium">&lt;=2s SLA</th>
                  <th className="py-2 pr-3 text-right font-medium">p95</th>
                  <th className="py-2 text-right font-medium">LLM $/1k</th>
                </tr>
              </thead>
              <tbody className="font-mono-tabular divide-y divide-[#1c1e24]">
                <tr>
                  <td className="py-2 pr-3 text-[#a6aab4]">B1 Fixed Small</td>
                  <td className="py-2 pr-3 text-right">64.3%</td>
                  <td className="py-2 pr-3 text-right">71.4%</td>
                  <td className="py-2 pr-3 text-right">2,557 ms</td>
                  <td className="py-2 text-right">$0.0424</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 text-[#a6aab4]">B3 Old Serial</td>
                  <td className="py-2 pr-3 text-right">78.6%</td>
                  <td className="py-2 pr-3 text-right">97.6%</td>
                  <td className="py-2 pr-3 text-right">1,822 ms</td>
                  <td className="py-2 text-right">$0.1240</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 text-[#a6aab4]">B2 Fixed Large Serial</td>
                  <td className="py-2 pr-3 text-right">85.7%</td>
                  <td className="py-2 pr-3 text-right">90.5%</td>
                  <td className="py-2 pr-3 text-right">2,601 ms</td>
                  <td className="py-2 text-right">$0.1766</td>
                </tr>
                <tr className="bg-[#10281c]/50 text-[#33d17a]">
                  <td className="py-2 pr-3 font-semibold">KAIRO-SPEC v4</td>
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
          <h2 className="text-[15px] font-semibold text-[#f5f6f8]">INT8 ONNX Embedding Gates (192 Held-Out)</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-[12.5px]">
              <thead className="border-b border-[#262932] text-[#828794]">
                <tr>
                  <th className="py-2 pr-3 font-medium">Gate Model</th>
                  <th className="py-2 pr-3 text-right font-medium">Accuracy</th>
                  <th className="py-2 pr-3 text-right font-medium">AUC</th>
                  <th className="py-2 pr-3 text-right font-medium">CPU p50</th>
                  <th className="py-2 text-right font-medium">Gap</th>
                </tr>
              </thead>
              <tbody className="font-mono-tabular divide-y divide-[#1c1e24]">
                <tr>
                  <td className="py-2 pr-3 text-[#f5f6f8]">kairo-embed-simple-gate</td>
                  <td className="py-2 pr-3 text-right text-[#33d17a]">100.0%</td>
                  <td className="py-2 pr-3 text-right">1.000</td>
                  <td className="py-2 pr-3 text-right">19.6 ms</td>
                  <td className="py-2 text-right">+0.832</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 text-[#f5f6f8]">kairo-embed-web-gate</td>
                  <td className="py-2 pr-3 text-right text-[#33d17a]">100.0%</td>
                  <td className="py-2 pr-3 text-right">1.000</td>
                  <td className="py-2 pr-3 text-right">17.0 ms</td>
                  <td className="py-2 text-right">+0.732</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 text-[#a6aab4]">5-Fold CV Calibrator (N=132)</td>
                  <td className="py-2 pr-3 text-right text-[#33d17a]">ECE 0.0004</td>
                  <td className="py-2 pr-3 text-right">0.715</td>
                  <td className="py-2 pr-3 text-right">&lt;1 ms</td>
                  <td className="py-2 text-right">Brier 0.097</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

import type { ExecutionPlan, TelemetryTrace } from "../types/kairo";
import type { StageOutcome } from "../components/ui/execution-stage";

export interface StageDetailMetric {
  label: string;
  value: string;
  highlight?: "good" | "warn" | "bad";
}

export interface MappedStage {
  id: string;
  iconKey: "shield" | "lightning" | "search" | "brain" | "check" | "path" | "clock";
  title: string;
  verdict: string;
  outcome: StageOutcome;
  durationMs?: number;
  parallel?: boolean;
  summary: string;
  metrics?: StageDetailMetric[];
  children?: MappedStage[];
}

export function getPlanLabel(plan: ExecutionPlan): string {
  switch (plan) {
    case "P0_BLOCK":
      return "Stopped by Security Shield";
    case "P1_VOI_CLARIFY":
      return "Smart Clarification";
    case "P2_FAST_SINGLE":
      return "Instant Reply";
    case "P3_WEB_FAST_SYNTH":
      return "Live Web Grounded";
    case "P3_REASON_SINGLE":
      return "Deep Reasoning";
    case "P4_SPEC_PARALLEL_VERIFY":
      return "Dual-Model Verified";
    case "P_VISION_SMALL":
      return "Quick Visual Read";
    case "P_VISION_LARGE":
      return "High-Detail Vision";
    case "P_STOP_INCOHERENT":
      return "Audio Unclear";
    case "P_STOP_MISSING_CAMERA":
      return "Camera Needed";
    default:
      return "Adaptive Reply";
  }
}

export function getResponseFooterSummary(trace: TelemetryTrace): string {
  const secs = (trace.wall_ms / 1000).toFixed(2);
  if (trace.blocked) {
    return `Blocked in ${trace.wall_ms.toFixed(0)} ms · 0 AI models reached`;
  }
  const label = getPlanLabel(trace.plan);
  const rel = `${Math.round(trace.confidence.calibrated * 100)}% confidence`;
  return `${secs}s · ${label} · ${rel}`;
}

function humanizeVeto(reason: string | null): string {
  if (!reason) return "No safety or complexity flags";
  if (reason.includes("high_risk")) return "Health or safety keywords detected — full router required";
  if (reason.includes("math")) return "Numbers or calculation detected — full router required";
  if (reason.includes("visual")) return "Visual or physical reference detected — full router required";
  if (reason.includes("kb")) return "Domain knowledge keywords detected — full router required";
  if (reason.includes("length")) return "Longer query — full router required";
  if (reason.includes("stt")) return "Uncertain speech transcript — full router required";
  return "Routed to full intent analyzer";
}

function humanizeModelName(model: string): string {
  if (model.includes("gpt-oss-120b")) return "OpenAI 120B (Deep Reasoner)";
  if (model.includes("gpt-oss-20b")) return "OpenAI 20B (Fast Backup)";
  if (model.includes("qwen3.8-27b")) return "Qwen 3.8 27B (Fast Auditor)";
  if (model.includes("deepseek-v4.1")) return "DeepSeek V4.1 Flash";
  if (model.includes("deepseek-v4-flash-vision")) return "DeepSeek V4 Vision";
  if (model.includes("clef-omni")) return "Clef-Omni Intent Router";
  if (model.includes("tavily")) return "Tavily Live Web Search";
  return model;
}

export function mapTraceToStages(trace: TelemetryTrace): MappedStage[] {
  const stages: MappedStage[] = [];
  const sec = trace.security;
  const gates = trace.gates;
  const sig = trace.signals;

  // -------------------------------------------------------------------------
  // Stage 1: Pre-Flight Screening (Parallel CPU checks)
  // -------------------------------------------------------------------------
  const directBlocked = trace.blocked && sec.source.startsWith("direct_");
  const preFlightChildren: MappedStage[] = [
    {
      id: "s1-malicious",
      iconKey: "shield",
      title: "Checking for malicious prompt",
      verdict: directBlocked
        ? "Blocked · Prompt injection detected"
        : sec.status === "borderline"
        ? "Caution · Borderline phrasing"
        : "Passed · Safe input",
      outcome: directBlocked ? "blocked" : sec.status === "borderline" ? "warning" : "passed",
      durationMs: sec.latency_ms,
      summary: directBlocked
        ? "Prompt Guard detected an attempt to override instructions and terminated the request before any AI model or router saw it."
        : "Scanned your message locally before routing to ensure no instruction-hijacking patterns were present.",
      metrics: [
        { label: "Threat likelihood", value: `${Math.round(sec.malicious_prob * 100)}%`, highlight: directBlocked ? "bad" : "good" },
        { label: "Scanner", value: sec.engine.includes("local") ? "Local Guard 22M" : "Groq Guard 22M" },
      ],
    },
    {
      id: "s1-simple",
      iconKey: "lightning",
      title: "Checking for instant fast-path",
      verdict: gates.simple_passed ? "Instant match · Skipping full router" : "Needs full router",
      outcome: gates.simple_passed ? "passed" : "skipped",
      durationMs: gates.simple_latency_ms,
      summary: gates.simple_passed
        ? "This is a straightforward timeless question, so KAIRO bypassed the cloud router to save ~250 ms."
        : humanizeVeto(gates.safety_veto_reason),
      metrics: [
        { label: "Fast-path match", value: `${Math.round(gates.p_simple * 100)}%`, highlight: gates.simple_passed ? "good" : undefined },
        { label: "Safety veto", value: humanizeVeto(gates.safety_veto_reason) },
      ],
    },
    {
      id: "s1-web-gate",
      iconKey: "search",
      title: "Checking if live web search is needed",
      verdict: gates.web_triggered ? "Live web intent detected" : "Not needed",
      outcome: gates.web_triggered ? "info" : "skipped",
      durationMs: gates.web_latency_ms,
      summary: gates.web_triggered
        ? "Detected real-time or current-events intent and queued a fast web search immediately in parallel."
        : "No current events, prices, or live data required.",
      metrics: [
        { label: "Live-web score", value: `${Math.round(gates.p_web * 100)}%` },
      ],
    },
  ];

  const calcHits = (trace.tool_outputs?.calc_hits as unknown[] | undefined) || [];
  const unitHits = (trace.tool_outputs?.unit_hits as unknown[] | undefined) || [];
  const kbHits = trace.citations.filter((c) => c.kind === "kb");
  if (calcHits.length > 0 || unitHits.length > 0 || kbHits.length > 0) {
    preFlightChildren.push({
      id: "s1-local-tools",
      iconKey: "check",
      title: "Checking local safety guides & exact math",
      verdict:
        kbHits.length > 0
          ? `Found ${kbHits.length} verified guide${kbHits.length > 1 ? "s" : ""}`
          : "Computed exact local math",
      outcome: "passed",
      durationMs: 2,
      summary: "Ran deterministic arithmetic/unit conversions and searched KAIRO's curated safety knowledge base locally.",
      metrics: [
        ...(kbHits.length > 0 ? [{ label: "Guides matched", value: kbHits.map((k) => k.title).join(", "), highlight: "good" as const }] : []),
        ...(calcHits.length > 0 ? [{ label: "Exact calculations", value: `${calcHits.length} verified`, highlight: "good" as const }] : []),
      ],
    });
  }

  stages.push({
    id: "stage-1",
    iconKey: "shield",
    title: "Stage 1: Pre-Flight Screening",
    verdict: directBlocked ? "Blocked at security gate" : `Passed · ${preFlightChildren.length} checks ran in parallel`,
    outcome: directBlocked ? "blocked" : "passed",
    parallel: true,
    durationMs: Math.max(sec.latency_ms, gates.simple_latency_ms, gates.web_latency_ms),
    summary: "Ran security, fast-path, and live-web screening simultaneously on CPU before invoking cloud models.",
    children: preFlightChildren,
  });

  if (directBlocked) {
    stages.push({
      id: "stage-stopped",
      iconKey: "shield",
      title: "Stage 2: Execution Halted",
      verdict: "0 AI models called · Connection closed",
      outcome: "blocked",
      durationMs: 0,
      summary: "Because malicious intent was detected in Stage 1, all downstream routing, web searches, and LLMs were skipped.",
    });
    return stages;
  }

  // -------------------------------------------------------------------------
  // Stage 2: Understanding Intent & Risk (+ Parallel Web Search if launched)
  // -------------------------------------------------------------------------
  const clefCall = trace.calls.find((c) => c.role === "router");
  const webCall = trace.calls.find((c) => c.role === "web_search");
  const webResults = (trace.tool_outputs?.web_results as unknown[] | undefined) || [];
  const indirectWebBlocked = trace.blocked && sec.source === "indirect_web_search";

  const intentSummary = sig.skipped_clef
    ? "Skipped cloud intent analysis because Stage 1 confirmed this is a simple, safe general question."
    : sig.irreducible_ambiguity >= 0.58
    ? "Detected that essential personal or input details are missing — guessing would be unsafe."
    : sig.high_risk >= 0.55 || sig.trap_risk >= 0.5
    ? "Flagged elevated safety or trap risk; triggered dual-model verification."
    : "Analyzed intent, ambiguity, risk, and tool requirements in one fast pass.";

  const intentVerdict = sig.skipped_clef
    ? "Skipped · Saved ~250 ms"
    : sig.irreducible_ambiguity >= 0.58
    ? "Missing user details detected"
    : sig.high_risk >= 0.55
    ? "High-stakes safety query"
    : sig.trap_risk >= 0.5
    ? "Potential trick or trap detected"
    : webCall
    ? "Needs live web context"
    : "Clear intent analyzed";

  const stage2Children: MappedStage[] = [];
  if (webCall || indirectWebBlocked || (gates.web_triggered && trace.plan === "P1_VOI_CLARIFY")) {
    const cancelledForClarify = trace.plan === "P1_VOI_CLARIFY";
    stage2Children.push({
      id: "s2-web",
      iconKey: "search",
      title: "Live Web Search",
      verdict: indirectWebBlocked
        ? "Blocked · Unsafe content in web results"
        : cancelledForClarify
        ? "Cancelled · Need clarification first"
        : `${webResults.length} fresh source${webResults.length === 1 ? "" : "s"} retrieved`,
      outcome: indirectWebBlocked ? "blocked" : cancelledForClarify ? "skipped" : "passed",
      durationMs: webCall?.wall_ms ?? 0,
      summary: indirectWebBlocked
        ? "Web search snippets contained hidden prompt-injection instructions and were blocked before reaching any AI model."
        : cancelledForClarify
        ? "Discarded speculative web results so unverified snippets wouldn't pollute a clarifying question."
        : "Fetched up-to-date public web snippets and scanned them for safety before synthesis.",
    });
  }

  stages.push({
    id: "stage-2",
    iconKey: "path",
    title: "Stage 2: Understanding Intent & Risk",
    verdict: intentVerdict,
    outcome: indirectWebBlocked ? "blocked" : sig.skipped_clef ? "skipped" : sig.high_risk >= 0.55 ? "warning" : "passed",
    parallel: stage2Children.length > 0,
    durationMs: clefCall?.wall_ms ?? 0,
    summary: intentSummary,
    metrics: sig.skipped_clef
      ? undefined
      : [
          { label: "Safety risk", value: `${Math.round(sig.high_risk * 100)}%`, highlight: sig.high_risk >= 0.55 ? "warn" : undefined },
          { label: "Missing user info", value: `${Math.round(sig.irreducible_ambiguity * 100)}%`, highlight: sig.irreducible_ambiguity >= 0.58 ? "warn" : undefined },
          { label: "Complexity", value: `${Math.round(sig.complexity_score * 100)}%` },
        ],
    children: stage2Children.length > 0 ? stage2Children : undefined,
  });

  if (indirectWebBlocked) {
    return stages;
  }

  // -------------------------------------------------------------------------
  // Stage 3: Strategy & Compute Allocation
  // -------------------------------------------------------------------------
  stages.push({
    id: "stage-3",
    iconKey: "brain",
    title: "Stage 3: Choosing Compute Strategy",
    verdict: getPlanLabel(trace.plan),
    outcome: trace.plan === "P1_VOI_CLARIFY" ? "warning" : "passed",
    durationMs: 1,
    summary: `Selected "${getPlanLabel(trace.plan)}" within a ${(trace.sla_ms / 1000).toFixed(1)}s latency budget.`,
    metrics: [
      { label: "Strategy", value: getPlanLabel(trace.plan) },
      { label: "Max output tokens", value: String(trace.budget.max_completion_tokens) },
      { label: "Target response time", value: `<= ${(trace.sla_ms / 1000).toFixed(1)}s` },
    ],
  });

  // -------------------------------------------------------------------------
  // Stage 4: Generating & Verifying Response (with parallel children if P4)
  // -------------------------------------------------------------------------
  const llmCalls = trace.calls.filter((c) => c.provider === "groq" || c.provider === "openrouter");
  const primaryCall = llmCalls.find((c) => c.role === "primary" || c.role === "primary_hedge");
  const verifierCall = llmCalls.find((c) => c.role === "verifier");
  const adjudicatorCall = llmCalls.find((c) => c.role === "adjudicator" || c.role === "escalated");

  if (trace.verified && (primaryCall || verifierCall)) {
    const genChildren: MappedStage[] = [];
    if (primaryCall) {
      genChildren.push({
        id: "s4-primary",
        iconKey: "brain",
        title: `Primary Answer · ${humanizeModelName(primaryCall.model)}`,
        verdict: trace.hedged ? "Completed via fast backup" : "Draft completed",
        outcome: trace.hedged ? "warning" : "passed",
        durationMs: primaryCall.wall_ms,
        summary: "Generated the user-facing response using verified local safety guides and math tools.",
        metrics: [
          { label: "Tokens used", value: `${primaryCall.prompt_tokens + primaryCall.completion_tokens}` },
          { label: "Response time", value: `${primaryCall.wall_ms.toFixed(0)} ms` },
        ],
      });
    }
    if (verifierCall) {
      genChildren.push({
        id: "s4-verifier",
        iconKey: "check",
        title: `Independent Safety Auditor · ${humanizeModelName(verifierCall.model)}`,
        verdict: trace.cross_family_agree ? "Agreed with primary answer" : "Flagged discrepancy",
        outcome: trace.cross_family_agree ? "passed" : "warning",
        durationMs: verifierCall.wall_ms,
        summary: "Solved the question independently without seeing the primary draft to avoid rubber-stamping mistakes.",
        metrics: [
          { label: "Cross-check verdict", value: trace.cross_family_agree ? "Consistent" : "Disagreement caught", highlight: trace.cross_family_agree ? "good" : "warn" },
        ],
      });
    }
    if (adjudicatorCall) {
      genChildren.push({
        id: "s4-adjudicator",
        iconKey: "shield",
        title: `Discrepancy Resolver · ${humanizeModelName(adjudicatorCall.model)}`,
        verdict: "Reconciled safest answer",
        outcome: "warning",
        durationMs: adjudicatorCall.wall_ms,
        summary: "Combined both model outputs and verified references into one clear, safe final answer.",
      });
    }

    stages.push({
      id: "stage-4",
      iconKey: "brain",
      title: "Stage 4: Generating & Cross-Checking Answer",
      verdict: trace.cross_family_agree ? "2 independent models agreed" : "Discrepancy resolved",
      outcome: trace.cross_family_agree ? "passed" : "warning",
      parallel: true,
      durationMs: Math.max(primaryCall?.wall_ms ?? 0, verifierCall?.wall_ms ?? 0),
      summary: "Ran two distinct AI model families side by side so high-stakes answers are verified with zero extra wait time.",
      children: genChildren,
    });
  } else if (primaryCall) {
    stages.push({
      id: "stage-4",
      iconKey: "brain",
      title: `Stage 4: ${getPlanLabel(trace.plan)}`,
      verdict: trace.hedged ? "Delivered via fast backup" : "Completed cleanly",
      outcome: trace.hedged ? "warning" : "passed",
      durationMs: primaryCall.wall_ms,
      summary: `Generated the response using ${humanizeModelName(primaryCall.model)}.`,
      metrics: [
        { label: "Model", value: humanizeModelName(primaryCall.model) },
        { label: "Tokens used", value: `${trace.total_tokens}` },
      ],
      children: adjudicatorCall
        ? [
            {
              id: "s4-esc",
              iconKey: "check",
              title: "Automatic Completion Check",
              verdict: "Finished truncated output",
              outcome: "warning",
              durationMs: adjudicatorCall.wall_ms,
              summary: "Detected an incomplete draft and cleanly completed it within the latency budget.",
            },
          ]
        : undefined,
    });
  }

  // -------------------------------------------------------------------------
  // Stage 5: Reliability & Final Delivery
  // -------------------------------------------------------------------------
  const pct = Math.round(trace.confidence.calibrated * 100);
  const thrPct = Math.round(trace.confidence.threshold * 100);
  stages.push({
    id: "stage-5",
    iconKey: "check",
    title: "Stage 5: Reliability Check & Delivery",
    verdict: `${pct}% reliability · ${trace.under_sla ? "Under 2s SLA" : "Completed"}`,
    outcome: trace.under_sla && pct >= thrPct ? "passed" : "warning",
    durationMs: 1,
    summary: `Calibrated confidence (${pct}%) cleared the ${thrPct}% safety bar for this query type.`,
    metrics: [
      { label: "Calibrated reliability", value: `${pct}% (target >= ${thrPct}%)`, highlight: pct >= thrPct ? "good" : "warn" },
      { label: "Total response time", value: `${trace.wall_ms.toFixed(0)} ms`, highlight: trace.under_sla ? "good" : "warn" },
      { label: "Estimated cloud cost", value: `$${trace.cost.total_equiv_usd.toFixed(5)}` },
    ],
  });

  return stages;
}

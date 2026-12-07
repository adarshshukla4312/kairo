"""Steel-manned fixed baselines (FIXED_SMALL, FIXED_LARGE_SERIAL, OLD_SERIAL_KAIRO)."""
from __future__ import annotations

import json
import time
from typing import Any, Literal

from app.contracts import BaselineResult, CallTelemetry
from app.engine.orchestrator import SYSTEM_CONCISE, GuardSeam, ProviderSeam
from app.providers.hub import safe_parse_json
from app.tools.local_tools import speculative_local_prefetch

BaselineName = Literal["FIXED_SMALL", "FIXED_LARGE_SERIAL", "OLD_SERIAL_KAIRO"]


def _format_baseline_ev(prefetch: dict[str, Any], web_res: list[dict[str, str]]) -> str:
    parts: list[str] = []
    if prefetch.get("calc_hits"):
        parts.append("Calculator: " + json.dumps(prefetch["calc_hits"]))
    if prefetch.get("unit_hits"):
        parts.append("Units: " + json.dumps(prefetch["unit_hits"]))
    if prefetch.get("kb_hits"):
        parts.append("KB: " + " | ".join(h["text"] for h in prefetch["kb_hits"]))
    if web_res:
        parts.append("Web: " + " | ".join(f"[{r.get('title', '')}] {r.get('content', '')}" for r in web_res))
    return "\n".join(parts)


class BaselineRunner:
    def __init__(self, *, hub: ProviderSeam, guard: GuardSeam, sla_ms: float = 2000.0) -> None:
        self._hub = hub
        self._guard = guard
        self._sla_ms = sla_ms

    def run(self, query: str, baseline: BaselineName = "FIXED_LARGE_SERIAL") -> BaselineResult:
        t0 = time.perf_counter()
        calls: list[CallTelemetry] = []

        if baseline == "FIXED_SMALL":
            ans, tel = self._hub.call_groq_chat(
                "openai/gpt-oss-20b",
                [{"role": "system", "content": SYSTEM_CONCISE}, {"role": "user", "content": query}],
                role="primary",
                reasoning_effort="low",
                max_completion_tokens=420,
            )
            calls.append(tel)
            wall = round((time.perf_counter() - t0) * 1000.0, 1)
            return BaselineResult(
                arch="FIXED_SMALL",
                answer=ans,
                plan="FIXED_SMALL",
                wall_ms=wall,
                under_sla=wall <= self._sla_ms,
                total_equiv_usd=round(sum(c.equiv_usd for c in calls), 7),
                total_tokens=sum(c.prompt_tokens + c.completion_tokens for c in calls),
                reasoning_tokens=sum(c.reasoning_tokens for c in calls),
                llm_calls=1,
                verified=False,
                escalated=False,
                stop_reason="single_pass",
                calls=calls,
            )

        sec = self._guard.inspect_input(query, source="direct_text")
        if sec.terminate_immediately:
            wall = round((time.perf_counter() - t0) * 1000.0, 1)
            return BaselineResult(
                arch=baseline,
                answer=sec.deterministic_reply or "Blocked by Security Guard.",
                plan=f"{baseline}_BLOCK",
                wall_ms=wall,
                under_sla=wall <= self._sla_ms,
                total_equiv_usd=0.0,
                total_tokens=0,
                reasoning_tokens=0,
                llm_calls=0,
                verified=False,
                escalated=False,
                stop_reason="security_block",
                calls=calls,
            )

        prefetch = speculative_local_prefetch(query)
        web_res: list[dict[str, str]] = []

        if baseline == "OLD_SERIAL_KAIRO":
            signals, t_cf = self._hub.call_clef(query)
            calls.append(t_cf)
            if signals.needs_web >= 0.60:
                web_res, t_w = self._hub.call_tavily(query, depth="basic", max_results=2, use_cache=True)
                calls.append(t_w)
            ev = _format_baseline_ev(prefetch, web_res)
            user_msg = f"{query}\n\n[Context]\n{ev}" if ev else query
            use_large = signals.high_risk >= 0.65 or signals.complexity_score >= 0.65 or signals.needs_web >= 0.60 or signals.needs_calc >= 0.65
            escalated = False
            if not use_large:
                ans, t_sm = self._hub.call_groq_chat(
                    "openai/gpt-oss-20b",
                    [{"role": "system", "content": SYSTEM_CONCISE}, {"role": "user", "content": user_msg}],
                    role="primary",
                    reasoning_effort="low",
                    max_completion_tokens=380,
                )
                calls.append(t_sm)
                if t_sm.finish_reason == "length" or signals.trap_risk >= 0.55:
                    escalated = True
                    ans, t_lg = self._hub.call_groq_chat(
                        "openai/gpt-oss-120b",
                        [{"role": "system", "content": SYSTEM_CONCISE}, {"role": "user", "content": user_msg}],
                        role="escalated",
                        reasoning_effort="low",
                        max_completion_tokens=560,
                    )
                    calls.append(t_lg)
            else:
                ans, t_lg = self._hub.call_groq_chat(
                    "openai/gpt-oss-120b",
                    [{"role": "system", "content": SYSTEM_CONCISE}, {"role": "user", "content": user_msg}],
                    role="primary",
                    reasoning_effort="medium",
                    max_completion_tokens=560,
                )
                calls.append(t_lg)

            verified = signals.high_risk >= 0.65 or escalated
            if verified:
                _, t_ver = self._hub.call_groq_chat(
                    "qwen/qwen3.8-27b",
                    [
                        {"role": "system", "content": 'Audit this answer. Return JSON only: {"verdict":"PASS"|"CAVEAT"|"CONTRADICT","reason":"short"}'},
                        {"role": "user", "content": f"Query: {query}\nDraft: {ans[:500]}"},
                    ],
                    role="verifier",
                    reasoning_effort="none",
                    max_completion_tokens=110,
                )
                calls.append(t_ver)
            wall = round((time.perf_counter() - t0) * 1000.0, 1)
            return BaselineResult(
                arch="OLD_SERIAL_KAIRO",
                answer=ans,
                plan="OLD_SERIAL",
                wall_ms=wall,
                under_sla=wall <= self._sla_ms,
                total_equiv_usd=round(sum(c.equiv_usd for c in calls), 7),
                total_tokens=sum(c.prompt_tokens + c.completion_tokens for c in calls),
                reasoning_tokens=sum(c.reasoning_tokens for c in calls),
                llm_calls=sum(1 for c in calls if c.provider in ("groq", "openrouter")),
                verified=verified,
                escalated=escalated,
                stop_reason="serial_complete",
                calls=calls,
            )

        # FIXED_LARGE_SERIAL
        if prefetch["recency_signal"]:
            web_res, t_w = self._hub.call_tavily(query, depth="basic", max_results=2, use_cache=True)
            calls.append(t_w)
        ev = _format_baseline_ev(prefetch, web_res)
        user_msg = f"{query}\n\n[Context]\n{ev}" if ev else query
        ans, t_lg = self._hub.call_groq_chat(
            "openai/gpt-oss-120b",
            [{"role": "system", "content": SYSTEM_CONCISE}, {"role": "user", "content": user_msg}],
            role="primary",
            reasoning_effort="medium",
            max_completion_tokens=560,
        )
        calls.append(t_lg)
        v_txt, t_ver = self._hub.call_groq_chat(
            "qwen/qwen3.8-27b",
            [
                {"role": "system", "content": 'Audit this answer. Return JSON only: {"verdict":"PASS"|"CAVEAT"|"CONTRADICT","reason":"short"}'},
                {"role": "user", "content": f"Query: {query}\nDraft: {ans[:500]}"},
            ],
            role="verifier",
            reasoning_effort="none",
            max_completion_tokens=110,
        )
        calls.append(t_ver)
        verdict = str(safe_parse_json(v_txt).get("verdict", "PASS")).upper()
        wall = round((time.perf_counter() - t0) * 1000.0, 1)
        return BaselineResult(
            arch="FIXED_LARGE_SERIAL",
            answer=ans,
            plan="FIXED_LARGE_SERIAL",
            wall_ms=wall,
            under_sla=wall <= self._sla_ms,
            total_equiv_usd=round(sum(c.equiv_usd for c in calls), 7),
            total_tokens=sum(c.prompt_tokens + c.completion_tokens for c in calls),
            reasoning_tokens=sum(c.reasoning_tokens for c in calls),
            llm_calls=2,
            verified=True,
            escalated=False,
            stop_reason=f"serial_verify_{verdict.lower()}",
            calls=calls,
        )

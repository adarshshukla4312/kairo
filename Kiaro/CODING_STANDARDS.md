# KAIRO Coding Standards

1. **Python 3.11+ Strictness**: Type-annotate all public functions, models, and seams (`from __future__ import annotations`). Validate external payloads with Pydantic v2.
2. **Deep Modules & Clean Seams**: Keep orchestrator/engine logic decoupled from network providers and storage behind explicit dependency-injected seams (`ProviderClient`, `PromptGuard`, `GateBundle`, `TraceStore`).
3. **Vertical-Slice TDD**: Write a failing behavior test at the public seam before implementing each slice. Never mock internal helpers; swap adapters at the seam.
4. **KAIRO-SPEC v4 Provider Invariants**:
   - Always send `User-Agent: KAIRO-Engine/4.0` to Groq and strip `logprobs`, `top_logprobs`, `logit_bias`, and `messages[].name`.
   - Enforce Reasoning-Headroom Law: `openai/gpt-oss-120b (low)` ALWAYS gets `max_completion_tokens >= 560`; `qwen/qwen3.8-27b` ALWAYS runs `reasoning_effort="none"`.
   - Enforce Ambiguity-Before-Tools: if `irreducible_ambiguity >= 0.58` and not an acute hazard, discard speculative web search with non-blocking pool shutdown (`wait=False, cancel_futures=True`).
   - Enforce Cross-Family-Safe Tail-Hedging: never hedge `gpt-oss-120b` onto `qwen3.8` during `P4_SPEC_PARALLEL_VERIFY`.
5. **Frontend Standards**: Strict TypeScript (`tsc --noEmit`), dark-mode-only obsidian `#0f0f0f` tokens per `DESIGN.md`, `@phosphor-icons/react` only, `font-variant-numeric: tabular-nums` on all telemetry numbers, and `prefers-reduced-motion` support.
6. **Git Discipline**: Use Conventional Commits (`chore(scope): ...`, `feat(scope): ...`, `fix(scope): ...`). Never commit `.env`, `*.onnx`, `traces.db`, `.venv/`, or `node_modules/`.

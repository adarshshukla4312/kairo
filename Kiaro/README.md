# KAIRO (`SNH-AI-02`) — Sub-2-Second Adaptive Multimodal Inference Engine

KAIRO is an adaptive multimodal AI orchestration platform and Operate Control Room implementing **`KAIRO-SPEC v4`**: local INT8 ONNX embedding gates, hard air-gap Prompt Guard 2 (`22M`), single-trip Cloudflare Clef-Omni 7-signal routing, 3D Value-of-Information (VoI) deadline-SLA budgeting, zero-sycophancy parallel cross-family verification, and a 5-fold cross-validated logistic confidence calibrator.

## Architecture Overview

1. **Stage 0 — Parallel Local CPU (~20 ms):**
   - `kairo-embed-simple-gate` (`BAAI/bge-small-en-v1.5` INT8 ONNX, `32.35 MB`) + `< 0.2 ms` deterministic safety veto fast-tracks obvious timeless queries straight to `P2_FAST_SINGLE`, skipping Clef completely.
   - `kairo-embed-web-gate` (`BAAI/bge-small-en-v1.5` INT8 ONNX, `32.35 MB`) triggers speculative `Tavily-fast` search at `t ≈ 20 ms` only on live-web intent.
   - `Prompt-Guard-2-22M` (local ONNX if exported to `backend/model_cache/prompt-guard-2-22m/`, with Groq `meta-llama/llama-prompt-guard-2-22m` fallback) hard-blocks prompt injections (`p_malicious >= 0.85`) before any router or LLM runs, and re-scans retrieved web snippets prior to synthesis.
2. **Stage 1 — Single-Trip Control Plane (~250 ms):**
   - Cloudflare `@cf/cloudflare/clef-omni` evaluates `high_risk`, `irreducible_ambiguity`, `needs_calc`, `needs_web`, `needs_kb`, `trap_risk`, `complexity`, and conditional multimodal signals (`is_incoherent`, `needs_camera`, `vision_route`) in one HTTP call.
   - **Ambiguity-Before-Tools:** When `irreducible_ambiguity >= 0.58` and no acute hazard is present, speculative web searches are cancelled (`wait=False`) and KAIRO routes to `P1_VOI_CLARIFY`.
3. **Stage 2 — 3D VoI Budgeter, Parallel Race & Tail-Hedging:**
   - **Reasoning-Headroom Law:** `openai/gpt-oss-120b (low)` always receives `>= 560–640` `max_completion_tokens`; `qwen/qwen3.8-27b` always runs with `reasoning_effort="none"`.
   - **Zero-Sycophancy Parallel Race (`P4_SPEC_PARALLEL_VERIFY`):** Runs `gpt-oss-120b` alongside an independent cross-family JSON auditor (`qwen/qwen3.8-27b` or `openrouter/deepseek/deepseek-v4.1-flash-1017`), reconciled in `< 2 ms`.
   - **Cross-Family-Safe Tail-Hedging:** Hedges stalled `gpt-oss-120b` calls onto `openai/gpt-oss-20b (low)` (never `qwen3.8` during `P4`).
4. **Stage 3 — Calibrated Confidence & Optimal Stopping:**
   - 14-feature logistic calibrator (`bias = +2.0905`, out-of-fold `ECE = 0.0004`, `Brier = 0.0969`) tracks `C_t` against risk-tiered thresholds `tau(R)` and logs full telemetry to SQLite (`backend/trace_data/traces.db`).

## Directory Layout

- `backend/` — FastAPI + Python 3.11 engine, ONNX gates, local tools/KB, provider hub, SQLite store, and `pytest` suite.
- `frontend/` — React + TypeScript + Tailwind CSS v4 Operate Control Room featuring the WebGL **Kairo Orb**, morphing chat dock, liquid-glass processing capsule, pre-armed live video stage, Live Execution DAG, Telemetry Inspector Rail, Side-by-Side Baseline Comparator, and Benchmarks view.
- `DESIGN.md` — Locked dark-mode-only obsidian (`#0f0f0f`) and electric cobalt (`#0007cd` / `#638cff`) design system.
- `GLOSSARY.md` & `CODING_STANDARDS.md` — Domain vocabulary and engineering invariants.

## Quickstart

### 1. Environment Variables
Copy `.env.example` to `.env` in `c:\Projects\SNH\.env` (or `Kiaro/.env`) and populate `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, and `TAVILY_API_KEY`.

*(Optional)* Export gated `meta-llama/Llama-Prompt-Guard-2-22M` to local INT8 ONNX:
```powershell
cd backend
.\.venv\Scripts\python.exe scripts/export_prompt_guard_onnx.py
```

### 2. Backend (Python 3.11)
```powershell
cd backend
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\pytest.exe -v
.\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000
```

### 3. Frontend (Vite + React + TypeScript)
```powershell
cd frontend
npm install
npm run build
npm run dev -- --host 127.0.0.1 --port 5173
```

Open `http://127.0.0.1:5173/`.

## API Endpoints
- `GET /api/v1/health` — ONNX gate status, provider readiness, and live EWMA latency ledger.
- `POST /api/v1/infer` — Synchronous inference returning a full `TelemetryTrace`.
- `POST /api/v1/infer/stream` — Server-Sent Events (`stage_update`, `node_state`, `routing_decision`, `security_terminated`, `final_response`).
- `POST /api/v1/media/upload` & `POST /api/v1/audio/transcribe` — Pre-captured frame staging and Groq Whisper Turbo STT.
- `POST /api/v1/compare` — Live head-to-head comparison against `FIXED_SMALL`, `FIXED_LARGE_SERIAL`, or `OLD_SERIAL_KAIRO`.
- `GET /api/v1/traces` & `GET /api/v1/traces/{trace_id}` — SQLite trace history.
- `GET /api/v1/benchmarks/report` & `POST /api/v1/benchmarks/run` — Empirical 42-case / 192-case metrics and live 5-lane runner.

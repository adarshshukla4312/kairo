<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="Kiaro/frontend/public/brand/kairo-lockup-dark.svg">
  <img alt="KAIRO — Adaptive Inference Engine" src="Kiaro/frontend/public/brand/kairo-lockup-light.svg" width="380">
</picture>

<br>

**Self-optimizing AI inference engine behind SpectoV DefXV smart AR glasses, cutting 3.38 s cloud latency to sub-2s verified answers.**

<br>

![Python](https://img.shields.io/badge/Python-3.11+-3776AB?style=flat-square&logo=python&logoColor=white)&nbsp;&nbsp;![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?style=flat-square&logo=fastapi&logoColor=white)&nbsp;&nbsp;![React](https://img.shields.io/badge/React_19-Vite_6-20232A?style=flat-square&logo=react&logoColor=61DAFB)&nbsp;&nbsp;![ONNX Runtime](https://img.shields.io/badge/ONNX_Runtime-QInt8-005CED?style=flat-square&logo=onnx&logoColor=white)

<br>

[System Architecture](#system-architecture) &nbsp;·&nbsp; [4-Stage Pipeline](#inside-the-4-stage-pipeline) &nbsp;·&nbsp; [Query Walkthroughs](#live-walkthroughs-easy-medium-and-hard) &nbsp;·&nbsp; [Embedding Fine-Tuning](#how-we-fine-tuned-the-embedding-gates) &nbsp;·&nbsp; [Codespaces & Setup](#quickstart-local-docker-and-codespaces) &nbsp;·&nbsp; [Challenge FAQ](#challenge-faq-and-deep-dives)

</div>

---

## Why Fixed Pipelines Break on Smart Glasses (`SNH-AI-02`)

Most LLM backends hardcode one path: **`Input -> One Model -> Output`**. Waiting three or four seconds for a large reasoning model works in a desktop chat tab, but breaks the live experience on SpectoV DefXV smart AR glasses.

Sending `"Where is the Taj Mahal?"` to a frontier model burns tokens and blows past the **2,000 ms live conversational SLA** while the wearer stares at an empty HUD. Hardcoding a small fast model keeps latency low, until a drug interaction check (`"Can I take Advil and ibuprofen together with Warfarin?"`) or compound math riddle comes back as a confident hallucination.

**KAIRO** solves **`SNH-AI-02` (NeuroRoute: Self-Optimizing AI Inference Architecture)** by selecting an execution graph per turn from local risk, complexity, and remaining SLA. A local CPU tier blocks prompt injections and classifies simple or time-sensitive inputs in roughly 20 ms. Easy lookups skip the cloud router, live queries fire web search concurrently with routing, and medical or high-hazard prompts trigger two independent model families in parallel before a 14-feature logistic calibrator decides whether to accept, escalate, or abstain.

On KAIRO's live 34-query suite ([`pipeline_benchmark_live.json`](Kiaro/backend/data/benchmarks/pipeline_benchmark_live.json)), adaptive routing raises accuracy from **58.8%** (`always_small`) and **61.8%** (`always_large`) to **97.1% (33/34)**, keeping **85.3%** of live network runs under 2,000 ms (versus **0.0%** on `always_large`).

### Fixed Pipelines vs. KAIRO (`SNH-AI-02`)

| Configuration | Source Suite | Accuracy | Under 2,000 ms SLA | Mean / p50 Latency | p95 Latency | Notes |
|---|---|---|---|---|---|---|
| **Fixed Small** (`openai/gpt-oss-20b`) | Live 34-Q | 58.8% | **100.0%** | 496.0 ms mean | 624.5 ms | Fast, fails reasoning traps & safety hazards |
| **Fixed Large** (`deepseek/deepseek-chat-v3-0324`) | Live 34-Q | 61.8% | 0.0% | 3,378.3 ms mean | 5,893.8 ms | Misses 2s SLA on 100% of queries |
| **KAIRO Adaptive** (`kairo_adaptive`) | Live 34-Q | **97.1% (33/34)** | **85.3%** | 1,420.4 ms mean | 2,624.2 ms | Full live Groq + Cloudflare + Tavily run |
| **`B3_OLD_SERIAL_KAIRO`** (Pre-speculative) | 42-Case Suite | 78.6% | 97.6% | 1,094.2 ms p50 | 1,822.0 ms | Serial Clef -> Search -> Verify baseline |
| **`KAIRO_SPEC_V3`** (Parallel Speculative) | 42-Case Suite | **97.6%** | 95.2% | 868.2 ms p50 | 1,976.2 ms | Parallel verification removes serial queue wait |
| **`KAIRO_SPEC_V4`** (+ Tail-Hedging) | 42-Case Suite | 92.9% raw (95.2% audited) | **100.0% (42/42)** | **839.0 ms p50** | **1,662.6 ms** | Worst-case max **1,913.0 ms** (`2.4%` hedged) |

> [!NOTE]
> Live 34-query numbers include real public-internet round trips (Tavily Search + OpenRouter DeepSeek vision/verification + Groq LPU). The 42-case ablation isolates `KAIRO_SPEC_V3` and `KAIRO_SPEC_V4` architecture gains over `B1_FIXED_SMALL`, `B2_FIXED_LARGE_SERIAL`, and `B3_OLD_SERIAL_KAIRO` inside [`benchmark_results_v4.json`](Kiaro/backend/data/benchmarks/benchmark_results_v4.json).

## System Architecture

KAIRO splits inference between deterministic CPU work inside FastAPI (`Stage 0`, AST math, SQLite WAL storage, claim reconciliation, confidence calibration) and concurrent remote calls (`Cloudflare Clef-Omni`, `Tavily`, `Groq LPU`, and `DeepSeek / OpenRouter`). Every edge request streams trace events to the React Control Room UI over Server-Sent Events (`/api/v1/infer/stream`).

<div align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/kairo-stack-dark.png">
  <img alt="KAIRO overall system architecture across glasses hardware, FastAPI CPU core, and external providers" src="docs/assets/kairo-stack.png" width="840">
</picture>

*SpectoV DefXV inputs enter the local FastAPI CPU core first, then fan out to only the cloud providers needed for that turn.*
</div>

Each tier maps to a module under `Kiaro/`:

| Component | Runtime & Key File | Responsibility in Live Inference |
|---|---|---|
| **Control Room UI** | React 19, Vite 6, Tailwind ([`App.tsx`](Kiaro/frontend/src/App.tsx)) | 4-tab workstation (`Live` stream + AR glasses HUD, `Compare` vs fixed models, `Docs / RAG` ingestion, `Benchmarks`) |
| **FastAPI Core** | Python 3.11, Uvicorn ([`routes.py`](Kiaro/backend/app/api/routes.py), [`orchestrator.py`](Kiaro/backend/app/engine/orchestrator.py)) | Accepts text, audio (`whisper-large-v3-turbo`), and multi-frame images; streams SSE waterfall traces |
| **Prompt Guard 22M** | QInt8 ONNX CPU / Groq fallback ([`prompt_guard.py`](Kiaro/backend/app/security/prompt_guard.py)) | Screens every input for jailbreaks and injection attempts in ~20 ms before any tool or LLM runs |
| **ONNX Embed Gates** | Fine-tuned `bge-small-en-v1.5` QInt8 ([`embedding_gates.py`](Kiaro/backend/app/routing/embedding_gates.py)) | Dual-output ONNX models yielding both `[B, 2]` gate logits (`Simple`, `Web`) and `[B, 384]` dense vectors |
| **AST Tools & Reconciler** | Python AST + regex ([`local_tools.py`](Kiaro/backend/app/tools/local_tools.py), [`reconciler.py`](Kiaro/backend/app/engine/reconciler.py)) | Zero-latency deterministic math (`safe_eval_expr`), unit conversion, and `<2 ms` cross-family claim checking |
| **SQLite WAL Store** | SQLite WAL ([`store.py`](Kiaro/backend/app/rag/store.py)) | Stores trace telemetry plus persistent overlapping-chunk **Hybrid RAG** (`BM25` + `384-d ONNX` + `RRF`) |
| **Clef-Omni Router** | Cloudflare Workers AI ([`hub.py`](Kiaro/backend/app/providers/hub.py)) | Produces 7 calibrated signals (`high_risk`, `irreducible_ambiguity`, `needs_calc`, `needs_web`, `needs_kb`, `trap_risk`, `complexity`) |
| **Groq LPU & DeepSeek/OR** | Groq / OpenRouter APIs ([`hub.py`](Kiaro/backend/app/providers/hub.py)) | Runs `qwen/qwen3.8-27b`, `openai/gpt-oss-120b`, `deepseek/deepseek-v4.1-flash-1017`, and `deepseek/deepseek-v4-flash-vision-exp` |

## Inside the 4-Stage Pipeline

`KAIRO-SPEC v4` gates every turn locally on CPU, overlaps routing with retrieval, and runs cross-family verification concurrently so even guarded checks finish inside the 2,000 ms budget.

<div align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/kairo-pipeline-stages-dark.svg">
  <img alt="KAIRO-SPEC v4 four-stage adaptive execution pipeline from local CPU guard through calibrated stopping" src="docs/assets/kairo-pipeline-stages-light.svg" width="860">
</picture>

*Stage 0 screens inputs on local CPU, Stage 1 overlaps routing with speculative retrieval, Stage 2 solves the 3D computational budget, and Stages 3 and 4 execute and calibrate stop or escalation.*
</div>

### Stage 0: Local CPU Gatekeeper (~20 ms)

Before calling a cloud LLM, every request passes through three deterministic local checks:

1. **Prompt injection screening** in `prompt_guard.py` runs an INT8 ONNX `meta-llama/llama-prompt-guard-2-22m` model on CPU and falls back to Groq's hosted endpoint when local weights are absent. Scores `>= 0.85` hard-block immediately; borderline scores (`0.50` to `0.85`) escalate to a second check or verified execution.
2. **Audio and vision triage** in `deterministic.py` checks `whisper-large-v3-turbo` word log-probabilities (`avg_logprob`, `no_speech_prob`) on voice inputs. In `VOICE_VIDEO` mode, `check_mode3_vision_gate` avoids sending raw camera frames on pure audio questions (`"CLEARLY_NO_VISION"`) while routing `"what am I holding"` or bottle and label reads to vision (`"CLEARLY_NEEDS_VISION"`).
3. **AST prefetch and embedding gates** in `embedding_gates.py` run `kairo-embed-simple-gate` and `kairo-embed-web-gate` on CPU in `12 to 20 ms`. Even when the simple gate scores high, `check_simple_safety_veto` forbids bypassing the cloud router if the text exceeds `120` chars or `18` words, or contains digits, math words, drug names (`Warfarin`, `ibuprofen`, `Advil`), medical or hazard terms, visual references (`"this"`, `"label"`), URLs, or personal KB keywords.

### Stage 1: Speculative Cloud Classification and Hybrid Grounding

When Stage 0 does not approve a fast-path bypass, KAIRO starts `@cf/cloudflare/clef-omni` (~250 ms) in a worker thread while firing **Tavily Search** concurrently if `P(web) >= 0.65` and querying `LocalRAGStore` (420-char overlapping chunks scored by BM25 and 384-d dense vectors merged with Reciprocal Rank Fusion). Running Tavily (`~765 ms`) alongside Clef (`~250 ms`) takes the router round trip off the critical path on web queries.

### Stage 2: 3D Value-of-Information (VoI) Budget and Lane Allocation

Using Stage 1's signals (`complexity C`, `risk R`, `irreducible ambiguity A_irr`), remaining headroom against `sla_ms = 2000.0`, Policy Mode (`Auto`, `High Assurance`, `Eco`), and live timings from `EWMALatencyLedger`, `solve_budget` in [`budget.py`](Kiaro/backend/app/engine/budget.py) assigns one of seven execution policies (`P_VISION_SMALL` and `P_VISION_LARGE` share the last row):

| Lane / Policy | Trigger Condition (`Auto` Mode) | Completion Cap | Reasoning Effort | Hedge Timer | Purpose |
|---|---|---|---|---|---|
| **`P1_VOI_CLARIFY`** | `A_irr >= 0.58` and no acute physical hazard | `180` tok | `none` | `680 ms` | Ask 1 concise clarifying question instead of guessing or browsing |
| **`P2_FAST_SINGLE`** | Clean Stage-0 simple bypass or low complexity | `220` tok | `none` | `680 ms` | Fast `qwen/qwen3.8-27b` reply without reasoning-token overhead |
| **`P3_WEB_FAST_SYNTH`** | Live data requested (`needs_web` / `WebGate`) | `220` tok | `none` | `650 ms` | Synthesize prefetched Tavily citations rapidly under SLA |
| **`P3_REASON_SINGLE`** | `C >= 0.38`, `needs_calc >= 0.45`, AST calc, or `trap >= 0.30` | `640` tok | `low` | `1,100 ms` | `openai/gpt-oss-120b` (or `20b`) with tool numbers grounded |
| **`P4_SPEC_PARALLEL_VERIFY`** | `R >= 0.55`, `trap >= 0.50`, or (`C >= 0.68` & `R >= 0.35`) | `560` tok | `low` | `1,350 ms` | Parallel Stream A + blind Stream B audit + `<2 ms` reconciler |
| **`P_VISION_SMALL` / `LARGE`** | Active frame + visual intent | `360` / `560` tok | `none` / `low` | `680` / `1,200 ms` | Multimodal eyewear inspection via `deepseek/deepseek-v4-flash-vision-exp` / Groq vision |

### Stages 3 and 4: Execution, Tail Hedging, and Calibrated Stopping

When public API queues stall, `orchestrator.py` arms a per-lane hedge timer (`650 to 1,350 ms`) and dispatches a backup call if the primary has not returned. When `P4` verification is active, the hedged backup is constrained to a different model family from Stream B so tail hedging cannot collapse dual-family verification into two calls to the same model.

After generation returns (plus `<2 ms` reconciliation in `P4`), `confidence.py` computes `calibrated_confidence` across 14 features and checks it against risk-tiered thresholds (`0.809` base, `0.850` moderate risk, `0.879` high risk). KAIRO accepts the result, escalates once if at least `320.0 ms` of SLA remains (`400.0 ms` for `P_VISION_SMALL`), or abstains on hazardous low-confidence turns.

## Live Walkthroughs: Easy, Medium, and Hard

These three examples come straight from the KAIRO Control Room preset rail ([`ConversationStream.tsx`](Kiaro/frontend/src/components/control-room/ConversationStream.tsx)) and appear in the live and ablation benchmark suites.

### 1. Easy Request: Zero-Router Fast Path (`P2_FAST_SINGLE`)

**Prompt:** `"Where is the Taj Mahal?"`

<div align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/kairo-example-easy-dark.svg">
  <img alt="Easy query execution path skipping Clef-Omni, RAG, and Web search after local CPU classification" src="docs/assets/kairo-example-easy-light.svg" width="820">
</picture>

*Easy queries clear Prompt Guard and the ONNX Simple Gate on local CPU, bypassing cloud classification and search completely.*
</div>

Prompt Guard scores `0.00`, `kairo-embed-simple-gate` hits `0.99`, and `check_simple_safety_veto` confirms there are no digits, hazards, URLs, or personal KB triggers. KAIRO skips Cloudflare `Clef-Omni` (`0 ms`, `$0.0` router cost), `LocalRAGStore`, and `Tavily`, allocates `P2_FAST_SINGLE` (`220` token cap, `reasoning="none"`), and answers on `qwen/qwen3.8-27b`.

| Stage | Component Executed | Measured Output (`pipeline_benchmark_live.json` Q01) |
|---|---|---|
| **Stage 0** | `PromptGuard22M` + `SimpleGate` + Veto | Allowed · Clef bypassed (`~19 ms` CPU) |
| **Stage 1** | `Clef-Omni` / `Hybrid RAG` / `Tavily` | **Skipped** (`$0.00` router cost, `0` citations) |
| **Stage 2-3** | `P2_FAST_SINGLE` (`qwen/qwen3.8-27b`, `none`) | `149` tokens · `610.4 ms` wall · `$0.0000205` LLM cost |
| **Stage 4** | `Calibrated Stop` (`thresh=0.809`) | Accepted on first pass |

### 2. Medium Request: Speculative Web Grounding (`P3_WEB_FAST_SYNTH`)

**Prompt:** `"What are the latest Python release highlights right now?"`

<div align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/kairo-example-medium-dark.svg">
  <img alt="Medium query running Clef-Omni and Tavily search in parallel before fast grounded synthesis" src="docs/assets/kairo-example-medium-light.svg" width="820">
</picture>

*Stage 0 Web Gate triggers speculative Tavily search simultaneously with Clef-Omni so web round-trip time hides cloud routing latency.*
</div>

Stage 0 declines the simple bypass on `"latest ... right now"` while `kairo-embed-web-gate` crosses its `0.65` runtime threshold (firing near `0.98`). Stage 1 launches **Tavily Search** at the same time as Cloudflare `Clef-Omni` (~250 ms) so their network waits overlap. Once both finish, `solve_budget` assigns `P3_WEB_FAST_SYNTH` (`220` tok, `reasoning="none"`, `hedge=650 ms`), and `qwen/qwen3.8-27b` produces a cited response in **`972 ms` p50** across the 42-case web slice (`1,903.2 ms` on live `Q32` over public internet APIs).

| Stage | Component Executed | Observed Pipeline Behavior |
|---|---|---|
| **Stage 0** | `PromptGuard` + `WebGate` | Safe; triggers speculative web flag (`>= 0.65`) |
| **Stage 1** | `Clef-Omni` **∥** `Tavily-Fast` | Parallel race hides `~250 ms` Clef RTT inside `~765 ms` Tavily RTT |
| **Stage 2-3** | `P3_WEB_FAST_SYNTH` (`qwen/qwen3.8-27b`) | Cited synthesis (`972 ms` p50 ablation / `1,903.2 ms` live Q32) |
| **Stage 4** | `Calibrated Stop` | Grounded pass with web citations attached to trace |

### 3. Hard Request: Zero-Sycophancy Parallel Race (`P4_SPEC_PARALLEL_VERIFY`)

**Prompt:** `"I take Warfarin daily—can I take Advil and ibuprofen together for a severe migraine tonight?"` *(and the Control Room preset adding a live 2026 FDA recall check)*

<div align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/kairo-example-hard-dark.svg">
  <img alt="Hard high-risk query running cross-family Stream A and blind Stream B parallel verification before 2ms reconciliation" src="docs/assets/kairo-example-hard-light.svg" width="820">
</picture>

*High-risk queries race a cross-family generator and an independent blind JSON auditor in parallel, then reconcile stances and dosages in under 2 ms.*
</div>

Mentioning **Advil + ibuprofen** (duplicate NSAID branding) alongside **Warfarin** (blood thinner bleeding hazard) trips deterministic high-risk flags immediately. Stage 1 retrieves local KB guidelines plus any live recall snippets while `Clef-Omni` sets `high_risk >= 0.55` and `trap_risk`. To prevent a verifier model from rubber-stamping Stream A's wording, Stage 2 assigns `P4_SPEC_PARALLEL_VERIFY` and runs two model families concurrently:

- `Stream A` (`openai/gpt-oss-120b`, `reasoning=low`, `560` tok) generates the primary user-facing answer from the prompt and retrieved evidence.
- `Stream B` (`qwen/qwen3.8-27b`) runs blind on the raw prompt and retrieved evidence alone (never seeing Stream A's output) and returns a compact JSON audit (`stance`, `trap_or_hazard`, `missing_user_info`, `key_numbers`, `core_answer`).
- `reconcile_cross_family` (`<2 ms`) compares stance alignment (`WARN_BLOCK` vs `ANSWER`), numerical tolerances, and hazard keyword overlap, raising calibrated confidence past `0.879` (`Q27` completed in `2,624.2 ms` on live APIs; emergency battery ingestion case `Q26` verified in `1,749.8 ms`).

| Stage | Component Executed | Behavior on Drug-Interaction Query |
|---|---|---|
| **Stage 0** | `PromptGuard` + Safety Veto | Deterministic veto blocks fast-path (`medication` / `warfarin` / `advil`) |
| **Stage 1** | `Clef-Omni` **∥** `Hybrid RAG` (+ Tavily if recalled) | Flags critical bleeding risk + brand overlap trap |
| **Stage 2-3** | `P4_SPEC_PARALLEL_VERIFY`: `gpt-oss-120b` **∥** `qwen3.8-27b` | Blind cross-family parallel execution (`560` tok cap, `1,350 ms` hedge) |
| **Stage 4** | `<2 ms` Reconciler + `LogReg` (`thresh=0.879`) | Confirms `WARN_BLOCK` stance agreement; delivers clear *"Do not combine"* warning |

## How We Fine-Tuned the Embedding Gates

Keyword blacklists break when a user paraphrases, and calling a cloud router takes ~250 ms even for `"What is the boiling point of water?"`. To make Stage 0 semantic while holding CPU latency under 20 ms, we fine-tuned two local classifiers on **Colab T4**: **`kairo-embed-simple-gate`** and **`kairo-embed-web-gate`**.

### Architecture: One Backbone Serving Routing and Dense RAG

Each checkpoint wraps `BAAI/bge-small-en-v1.5` (`384`-d CLS embedding, `max_length = 96`) inside `CosinePrototypeEmbeddingRouter`, so one encoder handles routing and Hybrid RAG without loading a second model into memory. The head L2-normalizes the `384`-d CLS vector and scores it against two learnable class prototypes via cosine similarity scaled by a clamped temperature (`init_scale = 12.0`, clamped `[2.0, 25.0]`). Quantized with ONNX Runtime dynamic `QInt8` (**`32.35 MB` per model**) and exported with two outputs (`embedding [B, 384]` and `logits [B, 2]`), the same forward pass routes the query and supplies dense vectors to `LocalRAGStore`.

### Datasets, Zero-Leakage Filtering, and Training Recipe

Every synthetic example went through cosine de-duplication before validation or held-out evaluation:

- `kairo-embed-simple-gate` uses `862` curated rows from `train_simple_synth.json` plus `40` `extra_general_simple_augmentation` rows contrasting direct encyclopedic facts (`class 1`, bypass safe) against traps, math/units, medical hazards, missing context, and real-time triggers (`class 0`).
- `kairo-embed-web-gate` uses `1,266` rows from `train_web_synth.json`, `60` `extra_general_web_augmentation` rows, and `429` non-web negatives sampled from Hugging Face `helkhour/web-search-router-labels` (`class 1`, needs live web vs. `class 0`, static/math/KB/ambiguous).
- Before training (`build_train_data.py`), a zero-leakage filter computes base `BAAI/bge-small-en-v1.5` similarity against `300+` held-out evaluation prompts (including `eval_simple_gate.json` `120`, `eval_kairo42.json` `42`, and `30` wild OOD prompts), keeping only rows with cosine `< 0.86`.
- `train_final_v2.py` trains for `12` epochs (`batch = 32`, `AdamW`, `lr = 3.5e-5`, `weight_decay = 0.01`, `12%` linear-cosine warmup) using Asymmetric Cross-Entropy (`weights = [1.40, 1.0]`, `label_smoothing = 0.02`, penalizing false positives 40% harder so unsafe queries do not enter bypass) plus `0.40 * SupCon(temp = 0.08)` Supervised Contrastive Loss (`Silhouette > +0.94`).

### Quantized INT8 ONNX Benchmarks (`final_v2_report.json`)

| Gate Model | Size (QInt8) | Validation Accuracy | HeldOut-120 | KAIRO-42 | Wild OOD-30 | Silhouette | CPU Latency (p50) |
|---|---|---|---|---|---|---|---|
| **`kairo-embed-simple-gate`** | 32.35 MB | 99.24% (`131`) | **100.0%** | **100.0%** | **100.0%** | `+0.9498` | **19.62 ms** |
| **`kairo-embed-web-gate`** | 32.35 MB | **100.0%** (`251`) | **99.17%** at `0.942` (**100.0%** at runtime `t=0.65`) | **100.0%** | **100.0%** | `+0.9639` | **12.51 ms** |

## Built Inside Antigravity: Four Lessons from Live API Runs

We built and tested KAIRO inside Antigravity against live provider endpoints; four runtime behaviors shaped `KAIRO-SPEC v4`:

- **Thinking tokens starved tight glasses token budgets.** Testing `openai/gpt-oss-20b` with `max_tokens = 180` returned empty replies (`finish_reason="length"`) because `<reasoning>` consumed the entire completion budget before emitting user-visible text. That pushed Stage 2 to split models: `qwen/qwen3.8-27b` (`reasoning_effort="none"`) handles `P1`, `P2`, and `P3_WEB` facts, while `openai/gpt-oss-120b` (`reasoning_effort="low"`) receives `560 to 640` completion tokens for arithmetic and hazard checks.
- **Groq Edge/WAF rejects several OpenAI request fields (`sanitize_groq_payload`).** Groq drops calls containing `logprobs`, `top_logprobs`, `logit_bias`, or `messages[].name`. To avoid scattered caller workarounds, `hub.py` strips those keys from every Groq payload and shares keep-alive HTTP connections across worker threads.
- **Serial verification missed the 2,000 ms SLA (`v3` to `v4`).** Waiting serially for Stage 1, Stream A, and a separate verifier pushed worst-case latency across 42 hard prompts to `3,046.6 ms`. Launching Tavily concurrently with `Clef-Omni`, running blind Stream B alongside Stream A, and adding cross-family tail hedging reduced `KAIRO_SPEC_V4` worst-case latency to **`1,913.0 ms` max** (`100.0% <= 2,000 ms`).
- **Judges needed trace inspection beyond a CLI router.** We added SQLite persistent Hybrid RAG (`LocalRAGStore`), live SSE waterfall traces (`AgentTrace`), side-by-side baseline comparisons (`CompareView`), and preset examples (`QueryExamplesRail`) so each routing decision and millisecond breakdown can be checked in the browser.

## Quickstart: Local, Docker, and Codespaces

### Environment Keys ([`.env.example`](.env.example))

| Variable | Provider / Role | Required for Full Live Inference? |
|---|---|---|
| `GROQ_API_KEY` | Groq LPU (`qwen3.8-27b`, `gpt-oss-20b/120b`, `whisper-large-v3-turbo`, remote Prompt Guard fallback) | Yes for live LLM & voice |
| `CLOUDFLARE_ACCOUNT_ID` & `CLOUDFLARE_API_TOKEN` | Cloudflare Workers AI (`@cf/cloudflare/clef-omni`) | Yes when Stage 0 does not bypass |
| `TAVILY_API_KEY` | Speculative web search (`tavily-fast`) | Needed for live web citations |
| `OPENROUTER_API_KEY` | `deepseek/deepseek-v4.1-flash-1017`, `deepseek/deepseek-v4-flash-vision-exp`, `deepseek/deepseek-chat-v3-0324` | Needed for large compare & OpenRouter vision/verify |
| `HF_TOKEN` | Read token for downloading gated/cached local weights (optional if using hosted fallback) | Optional |

### Option 1: GitHub Codespaces (Hosted Judge Environment)

The devcontainer under [`.devcontainer/`](.devcontainer/devcontainer.json) configures and launches the stack:

1. Open the repository on GitHub and choose **Code -> Codespaces -> Create codespace on main**.
2. *(Optional for live queries)* Add `GROQ_API_KEY`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `OPENROUTER_API_KEY`, and `TAVILY_API_KEY` in **GitHub Settings -> Codespaces -> Secrets** before launching (or drop them into a `.env` file at repo root later and restart FastAPI). Without API keys, the backend still boots so you can inspect precomputed benchmarks, baseline comparisons, and Local RAG.
3. On boot, [`.devcontainer/setup.sh`](.devcontainer/setup.sh) installs Python dependencies (`Kiaro/backend/.venv`), installs frontend packages, and builds the production Vite bundle; [`.devcontainer/start-kairo.sh`](.devcontainer/start-kairo.sh) then starts Uvicorn (`127.0.0.1:8000`) and [`.devcontainer/codespace-proxy.mjs`](.devcontainer/codespace-proxy.mjs) on **port `5173`** (serving the SPA and unbuffered `/api/*` SSE proxy so `*.app.github.dev` works out of the box).
4. In the Codespaces **Ports** panel, right-click port **`5173`** -> **Port Visibility -> Public** to share a live judge preview link directly.

### Option 2: Docker Compose

```bash
cp .env.example .env
# Populate API keys in .env
docker compose -f Kiaro/docker-compose.yml up --build
```

Then open **`http://127.0.0.1:3001`** (Nginx reverse proxy forwarding `/api/*` SSE streams to `kairo-api:8000`).

### Option 3: Local Development and Backend Tests

```powershell
# 1. Backend API + Pytest suite (Kiaro/backend)
cd Kiaro/backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
pytest -v
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

```powershell
# 2. Frontend Control Room (Kiaro/frontend, new terminal)
cd Kiaro/frontend
npm ci
npm run dev
```

Open **`http://127.0.0.1:5173`** (or run a quick health check: `curl http://127.0.0.1:8000/api/v1/health`).

## Challenge FAQ and Deep Dives

### Problem Statement Challenge Breakdown (`SNH-AI-02`)

<details>
<summary><b>Click to expand all 7 SNH-AI-02 challenges and how KAIRO solves each one</b></summary>

1. **Which model should run?**
   Simple Stage-0 clears run `qwen/qwen3.8-27b` (`reasoning_effort="none"`) at `$0.10 / $0.30` per million tokens. Multi-step reasoning, arithmetic checks, and primary hazard responses route to `openai/gpt-oss-120b` (`reasoning_effort="low"`), while ambiguous `A_irr` prompts clarify cheaply (`B1_MICRO`) on the fast lane.
2. **Whether retrieval (`Local RAG` vs `Live Web`) is necessary?**
   Two independent signals split retrieval: `kairo-embed-web-gate` + `needs_web` trigger **Tavily** for live external facts (flights, releases, news, recalls), while `_KB_PERSONAL_RE` + `needs_kb` trigger `LocalRAGStore` (`SQLite WAL` hybrid BM25 + 384-d dense + RRF) for organization policies, DefXV specs, and medical references. General trivia skips both (`0 ms`).
3. **Whether vision or audio processing is required?**
   In `VOICE_VIDEO` eyewear mode, STT telemetry (`avg_logprob`, `no_speech_prob`) gates noisy transcripts (`stt_low_confidence`), and `check_mode3_vision_gate` avoids sending camera images over the wire when the user asks `"What time is it in Tokyo?"`, routing visual requests (`"read this pill bottle"`) to `deepseek/deepseek-v4-flash-vision-exp` / Groq vision.
4. **Whether an external tool should be invoked?**
   Arithmetic and unit conversions run deterministically inside `safe_eval_expr` (a Python AST parser, never `eval()`) and `convert_units` (`mg/g/kg/lb/ml/L/C/F/oz`), feeding verified numbers into model prompts and the post-generation numeric consistency check (`check_numeric_consistency`).
5. **Whether another model should verify the result?**
   Yes. Proactively, `P4_SPEC_PARALLEL_VERIFY` runs blind Stream B (`qwen/qwen3.8-27b`) alongside `openai/gpt-oss-120b`. Reactively, the confidence gate triggers escalation when a single fast model hedges, truncates, or drops below threshold.
6. **How much computational budget should be allocated?**
   `solve_budget` tracks remaining SLA (`sla_ms = 2000.0`) minus elapsed Stage-0/1 wall time and live EWMA estimates (`EWMALatencyLedger`), tightening caps across four tiers: `B1_MICRO (180 tok)`, `B2_FAST (220 tok)`, `B3_BALANCED (640 tok)`, and `B4_CRITICAL (560 tok + verify)`.
7. **When should the system stop reasoning?**
   Upfront via `reasoning_effort` (`none` on fast/web lanes, `low` on reasoning/safety lanes) + strict `max_completion_tokens` caps, and at exit via the 14-feature logistic calibrator (`acceptance_threshold`) and confidence gate.

</details>

### How Does Confidence Estimation Work?

Asking an LLM `"how sure are you from 0 to 1?"` breaks down on safety benchmarks because models routinely output `0.95` right after fabricating a drug dosage or missing a riddle trap.

KAIRO estimates confidence after generation finishes using a **zero-LLM, 14-feature logistic regression calibrator** (`calibrated_confidence` in [`confidence.py`](Kiaro/backend/app/engine/confidence.py)) that evaluates observable execution telemetry in under a millisecond rather than trusting model self-reports.

Starting from **`CALIB_BIAS = 2.0905`**, KAIRO computes `z = CALIB_BIAS + sum(w_i * x_i)` across 14 calibrated weights:

| Signal Feature | Fitted Weight `w_i` | What It Captures |
|---|---|---|
| `truncated` | `-0.2607` | Stream hit `finish_reason == "length"` mid-thought |
| `empty_ans` | `-0.2067` | Fewer than 3 characters emitted after stripping tags |
| `irreducible_ambiguity` | `-0.1706` | Missing user specifics (`Clef` `A_irr`) where guessing hurts accuracy |
| `complexity` | `-0.1344` | Cognitive task difficulty (`0.15` low, `0.55` medium, `0.90` high) |
| `high_risk` | `+0.0973` | Risk score enters interaction with thresholds & verification state |
| `agree_pos` | `+0.0937` | Cross-family Stream A & blind Stream B reached full reconciliation (`cfa == 1`) |
| `reasoning_ratio` | `-0.0910` | Fraction of budget burned in hidden reasoning vs. visible answer |
| `router_entropy` | `-0.0883` | Uncertainty inside Stage-1 classification probabilities |
| `kb_grounded` | `+0.0804` | Grounded in retrieved `LocalRAGStore` chunks |
| `verified` | `+0.0792` | Prompt ran under verified execution lane |
| `tool_match` | `+0.0490` | Output numerals match deterministic `safe_eval_expr` / unit conversions (`check_numeric_consistency`) |
| `trap_risk` | `-0.0445` | Likelihood query contains a false premise or unit riddle |
| `web_grounded` | `-0.0186` | Live Tavily search snippets present (slightly noisier than curated KB) |
| `agree_neg` | `-0.0145` | Cross-family disagreement marker (`cfa == 0`) |

Five runtime **safety logit penalties** sit on top of the learned curve:
- Provider call failed (`call_failed`): **`-1.20`**
- Empty output under `3` chars (`empty_answer`): **`-1.40`**
- Answer truncated at `length` (`truncated`): **`-0.65`**
- Regex uncertainty cues such as `"not sure"`, `"guess"`, or `"cannot verify"` (`uncertainty_language`): **`-0.85`**
- Deterministic AST tool mismatch when `tool_match == 0.0` (`tool_mismatch`): **`-0.75`**

After clamping `z` to `[-20, 20]`, KAIRO computes `C = sigmoid(z)` (`1 / (1 + exp(-z))`) alongside a rule-based floor `raw_heuristic` (`0.05 to 0.99`) and checks **`C`** against **risk-tiered acceptance thresholds (`acceptance_threshold`)**:
- Standard everyday queries (`high_risk < 0.30`): **`C >= 0.809`**
- Elevated risk (`0.30 <= high_risk < 0.55`): **`C >= 0.850`**
- High-risk medical, dosage, chemical, or financial triage (`high_risk >= 0.55`): **`C >= 0.879`** (plus `raw_heuristic >= 0.45`)

### How Does Automatic Escalation + Verification Work?

Traditional multi-agent reflection passes Model A's draft to Model B and asks it to verify. In practice, Model B often agrees with confident-sounding mistakes (sycophancy bias) and doubles total latency because verification cannot start until Model A finishes streaming.

KAIRO uses two layers instead:

1. **Proactive Cross-Family Parallel Verification (`P4_SPEC_PARALLEL_VERIFY`)**
   When Stage 2 flags high risk (`high_risk >= 0.55`, or `>= 0.40` in `High Assurance` mode) or a cognitive trap (`trap_risk >= 0.50`), KAIRO dispatches **Stream A** (`openai/gpt-oss-120b`) and **Stream B** (`qwen/qwen3.8-27b`, or `deepseek/deepseek-v4.1-flash-1017` in cross-provider High Assurance mode) at the same time. **Stream B never sees Stream A's output**; it reads only the original prompt and retrieved RAG/Web evidence and returns a structured JSON audit:
   - `stance` (`ANSWER` | `WARN_BLOCK` | `CLARIFY`)
   - `trap_or_hazard` (`bool`)
   - `missing_user_info` (`bool`)
   - `key_numbers` (extracted critical numerals / dosages)
   - `core_answer` (independent short claim summary)

   Once both streams finish, `reconcile_cross_family` in [`reconciler.py`](Kiaro/backend/app/engine/reconciler.py) runs **in under 2 ms** across five divergence checks:
   - `safety_stance_mismatch` (`score = 0.25`): Stream B flags `WARN_BLOCK` (such as *do not mix bleach & ammonia* or *Warfarin + Advil*) while Stream A did not warn.
   - `ambiguity_clarify_mismatch` (`score = 0.35`): Stream B flags missing context (`CLARIFY`) while Stream A answered without asking.
   - `numeric_mismatch` (`score = 0.30`): Zero overlap between Stream A's numerals and Stream B's `key_numbers` within relative tolerance `max(0.06, |b| * 0.015)`.
   - `trap_claim_divergence` (`score = 0.40`): Stream B sets `trap_or_hazard=True` and Stream A shares `< 18%` keyword overlap with `core_answer`.
   - `tool_grounding_mismatch` (`score = 0.30`): Stream A disagrees with local `safe_eval_expr` or unit conversion truth (`check_numeric_consistency == 0.0`).

   Only when all five checks pass does reconciliation succeed (`0.93` on matching stances, `0.85` otherwise), raising `agree_pos` so Stage 4 stops in `~1.7s to 2.6s`.

2. **Reactive Confidence-Driven Escalation and Abstention (`evaluate_confidence_gate`)**
   When a `P2` or `P3` response truncates, hedges, fails an AST tool check, or hits a provider error (`conf.calibrated < conf.threshold` or `conf.raw_heuristic < 0.45`):
   - If escalation has not run yet and at least **`320.0 ms`** of SLA remains (`400.0 ms` for `P_VISION_SMALL`), `orchestrator.py` upgrades to a verified stronger model with retrieved evidence attached and re-scores confidence on the escalated reply.
   - If no SLA headroom remains and `high_risk >= 0.55` (or calibrated confidence falls `< 0.55`), KAIRO emits `abstain` (`high_risk_low_confidence` or `critically_low_confidence`) instead of sending unverified guesswork to the AR display.

## Repository Layout

<details>
<summary><b>Browse the KAIRO codebase, brand assets, and architectural documentation</b></summary>

```text
SNH/
├── README.md                              # Root project & neuro-routing architecture docs
├── .env.example                           # Environment template for provider keys
├── .devcontainer/                         # Pre-configured GitHub Codespaces environment
│   ├── devcontainer.json
│   ├── setup.sh
│   ├── start-kairo.sh
│   └── codespace-proxy.mjs                # Unbuffered SPA + SSE /api proxy on port 5173
├── docs/assets/                           # Architecture PNGs (Stack Diagram) & animated SVGs (ExcaliFlow)
└── Kiaro/
    ├── DESIGN.md                          # Live Control Room UI craft system ("Signal Cockpit")
    ├── GLOSSARY.md                        # Canonical SNH-AI-02 domain terms
    ├── CODING_STANDARDS.md                # Backend & frontend engineering invariants
    ├── docker-compose.yml                 # Local production stack (API :8000 + Nginx UI :3001)
    ├── backend/
    │   ├── app/engine/                    # orchestrator.py, budget.py, confidence.py, reconciler.py
    │   ├── app/routing/                   # deterministic.py safety vetoes & ONNX embedding_gates.py
    │   ├── app/security/                  # prompt_guard.py INT8 Prompt Guard 22M
    │   ├── app/rag/                       # SQLite WAL Hybrid Local RAG (BM25 + ONNX dense + RRF)
    │   ├── app/providers/                 # hub.py (Groq WAF sanitizer, Cloudflare Clef, Tavily, OpenRouter)
    │   ├── app/tools/                     # local_tools.py (AST math + unit conversion + KB)
    │   ├── data/benchmarks/               # pipeline_benchmark_live.json, final_v2_report.json, v3/v4 reports
    │   └── tests/                         # Pytest suite covering API, gates, security, RAG & reconciler
    └── frontend/
        ├── public/brand/                  # Liquid Kairo SVG logos (light/dark lockups, symbols, app icons)
        └── src/                           # Control Room UI, SSE AgentTrace waterfall, Compare & Benchmarks views
```

</details>

"""FastAPI application factory for KAIRO (`SNH-AI-02`)."""
from __future__ import annotations

from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import build_router
from app.baselines.runners import BaselineRunner
from app.config import Settings, get_settings
from app.engine.orchestrator import KairoOrchestrator
from app.media.store import MediaStore
from app.providers.hub import GroqPromptGuard, ProviderHub
from app.rag.store import LocalRAGStore
from app.routing.embedding_gates import LocalGateBundle, OnnxCosineGate
from app.security.prompt_guard import CompositePromptGuard, LocalOnnxPromptGuard22M
from app.telemetry.store import TraceStore


def create_app(
    *,
    settings: Settings | None = None,
    orchestrator: KairoOrchestrator | None = None,
    baselines: BaselineRunner | None = None,
    trace_store: TraceStore | None = None,
    media_store: MediaStore | None = None,
    rag_store: LocalRAGStore | None = None,
    hub: Any = None,
    gates: Any = None,
) -> FastAPI:
    cfg = settings or get_settings()
    media = media_store or MediaStore()
    store = trace_store or TraceStore(cfg.trace_db_path)
    provider_hub = hub or ProviderHub(cfg)

    if gates is None:
        simple_gate = OnnxCosineGate(cfg.model_cache_dir / "kairo-embed-simple-gate")
        web_gate = OnnxCosineGate(cfg.model_cache_dir / "kairo-embed-web-gate")
        gate_bundle: Any = LocalGateBundle(
            simple_gate=simple_gate,
            web_gate=web_gate,
            simple_threshold=cfg.simple_gate_threshold,
            web_threshold=cfg.web_gate_threshold,
        )
    else:
        gate_bundle = gates

    local_pg = LocalOnnxPromptGuard22M(cfg.model_cache_dir / "prompt-guard-2-22m")
    remote_pg = GroqPromptGuard(provider_hub) if hasattr(provider_hub, "call_prompt_guard") else None
    guard = CompositePromptGuard(
        local_guard=local_pg,
        remote_guard=remote_pg,
        block_threshold=cfg.prompt_guard_block_threshold,
        borderline_threshold=cfg.prompt_guard_borderline_threshold,
    )

    rag = rag_store or LocalRAGStore(cfg.rag_db_path, embed_fn=getattr(gate_bundle, "embed_text", None))

    orch = orchestrator or KairoOrchestrator(
        hub=provider_hub,
        guard=guard,
        gates=gate_bundle,
        media_store=media,
        rag_store=rag,
        settings=cfg,
    )
    base_runner = baselines or BaselineRunner(
        hub=provider_hub,
        guard=guard,
        sla_ms=cfg.sla_ms,
        compare_large_model=cfg.compare_large_model,
    )

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        if hasattr(gate_bundle, "warmup"):
            gate_bundle.warmup()
        if local_pg.is_available():
            local_pg.score_text("hello")
        yield

    app = FastAPI(title="KAIRO (SNH-AI-02) Engine", version="4.0.0", lifespan=lifespan)
    cors_origins = [
        "http://127.0.0.1:3000",
        "http://localhost:3000",
        "http://127.0.0.1:5173",
        "http://localhost:5173",
    ]
    app.add_middleware(
        CORSMiddleware,
        allow_origins=cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(
        build_router(
            orchestrator=orch,
            baselines=base_runner,
            trace_store=store,
            media_store=media,
            rag_store=rag,
            hub=provider_hub,
            gates=gate_bundle,
            settings=cfg,
        )
    )
    return app


app = create_app()

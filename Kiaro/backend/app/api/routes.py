"""REST and SSE endpoints for KAIRO (`SNH-AI-02`)."""
from __future__ import annotations

import asyncio
import concurrent.futures
import json
from typing import Any

from fastapi import APIRouter, File, HTTPException, Response, UploadFile
from fastapi.responses import StreamingResponse

from app.baselines.runners import BaselineRunner
from app.config import Settings
from app.contracts import CompareRequest, CompareResponse, InferRequest, TelemetryTrace
from app.engine.orchestrator import KairoOrchestrator
from app.media.store import MediaStore
from app.telemetry.store import TraceStore


def build_router(
    *,
    orchestrator: KairoOrchestrator,
    baselines: BaselineRunner,
    trace_store: TraceStore,
    media_store: MediaStore,
    hub: Any,
    gates: Any,
    settings: Settings,
) -> APIRouter:
    router = APIRouter(prefix="/api/v1")

    @router.get("/health")
    def health() -> dict[str, Any]:
        p_status = hub.provider_status() if hasattr(hub, "provider_status") else {}
        ewma = hub.ledger.snapshot() if hasattr(hub, "ledger") else {}
        onnx_loaded = bool(
            getattr(gates, "_scores", None) is not None
            or (hasattr(gates, "_simple") and gates._simple.is_available() and gates._web.is_available())
        )
        return {
            "status": "ok",
            "onnx_gates_loaded": onnx_loaded,
            "providers": p_status,
            "ewma_ms": ewma,
            "sla_ms": settings.sla_ms,
        }

    @router.post("/infer", response_model=TelemetryTrace)
    def infer(req: InferRequest, response: Response) -> TelemetryTrace:
        trace = orchestrator.run(req)
        trace_store.save(trace)
        if trace.blocked:
            response.headers["Connection"] = "close"
        return trace

    @router.post("/infer/stream")
    async def infer_stream(req: InferRequest) -> StreamingResponse:
        loop = asyncio.get_running_loop()
        queue: asyncio.Queue[tuple[str, dict[str, Any]] | None] = asyncio.Queue()

        def sink(event: str, payload: dict[str, Any]) -> None:
            loop.call_soon_threadsafe(queue.put_nowait, (event, payload))

        def _worker() -> None:
            try:
                trace = orchestrator.run(req, event_sink=sink)
                trace_store.save(trace)
                if trace.blocked:
                    sink("final_response", trace.model_dump())
            finally:
                loop.call_soon_threadsafe(queue.put_nowait, None)

        pool = concurrent.futures.ThreadPoolExecutor(max_workers=1)
        pool.submit(_worker)
        pool.shutdown(wait=False)

        async def event_generator():
            while True:
                item = await queue.get()
                if item is None:
                    break
                ev, payload = item
                yield f"event: {ev}\ndata: {json.dumps(payload)}\n\n"
                if ev == "security_terminated":
                    # Wait for final_response or close immediately after emitting it
                    nxt = await queue.get()
                    if nxt is not None:
                        yield f"event: {nxt[0]}\ndata: {json.dumps(nxt[1])}\n\n"
                    return

        return StreamingResponse(
            event_generator(),
            media_type="text/event-stream",
            headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
        )

    @router.post("/media/upload")
    async def upload_media(file: UploadFile = File(...)) -> dict[str, Any]:
        raw = await file.read()
        if not raw:
            raise HTTPException(status_code=400, detail="Empty media upload")
        media_id = media_store.put(raw)
        return {"media_id": media_id, "raw_kb": max(1, round(len(raw) / 1024))}

    @router.post("/audio/transcribe")
    async def transcribe_audio(file: UploadFile = File(...)) -> dict[str, Any]:
        raw = await file.read()
        if not raw:
            raise HTTPException(status_code=400, detail="Empty audio upload")
        if not hasattr(hub, "call_groq_stt"):
            raise HTTPException(status_code=501, detail="STT provider unavailable")
        text, stt = hub.call_groq_stt(raw, filename=file.filename or "audio.webm")
        return {"text": text, "stt": stt.model_dump()}

    @router.post("/compare", response_model=CompareResponse)
    def compare(req: CompareRequest) -> CompareResponse:
        pool = concurrent.futures.ThreadPoolExecutor(max_workers=2)
        f_kairo = pool.submit(orchestrator.run, InferRequest(query=req.query, policy_mode=req.policy_mode))
        f_base = pool.submit(baselines.run, req.query, req.baseline)
        kairo_trace = f_kairo.result()
        base_res = f_base.result()
        pool.shutdown(wait=False)
        trace_store.save(kairo_trace)

        lat_delta = round(base_res.wall_ms - kairo_trace.wall_ms, 1)
        lat_pct = round((lat_delta / max(base_res.wall_ms, 1.0)) * 100.0, 1)
        cost_delta = base_res.total_equiv_usd - kairo_trace.cost.total_equiv_usd
        cost_pct = round((cost_delta / max(base_res.total_equiv_usd, 1e-9)) * 100.0, 1) if base_res.total_equiv_usd > 0 else 0.0
        return CompareResponse(
            query=req.query,
            kairo=kairo_trace,
            baseline=base_res,
            latency_delta_ms=lat_delta,
            latency_saved_pct=lat_pct,
            cost_saved_pct=cost_pct,
            tokens_delta=base_res.total_tokens - kairo_trace.total_tokens,
        )

    @router.get("/traces")
    def list_traces(limit: int = 30) -> dict[str, Any]:
        return {"traces": trace_store.list_recent(limit=limit)}

    @router.get("/traces/{trace_id}", response_model=TelemetryTrace)
    def get_trace(trace_id: str) -> TelemetryTrace:
        tr = trace_store.get(trace_id)
        if tr is None:
            raise HTTPException(status_code=404, detail="Trace not found")
        return tr

    @router.get("/benchmarks/report")
    def benchmarks_report() -> dict[str, Any]:
        bdir = settings.benchmarks_dir
        v4_path = bdir / "benchmark_results_v4.json"
        v3_path = bdir / "benchmark_results_v3.json"
        emb_path = bdir / "final_v2_report.json"

        v4 = json.loads(v4_path.read_text(encoding="utf-8")) if v4_path.exists() else {}
        v3 = json.loads(v3_path.read_text(encoding="utf-8")) if v3_path.exists() else {}
        emb = json.loads(emb_path.read_text(encoding="utf-8")) if emb_path.exists() else {}
        return {
            "v4": {"summary": v4.get("summary", {}), "record_count": len(v4.get("records", []))},
            "v3": {"summaries": v3.get("summaries", {})},
            "embedding_routers": emb,
        }

    return router

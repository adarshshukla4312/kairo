"""Local INT8 ONNX Cosine-Prototype embedding gates (~17-20 ms CPU, zero PyTorch)."""
from __future__ import annotations

import concurrent.futures
import json
import time
from pathlib import Path

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

from app.contracts import EmbeddingGateScores, STTTelemetry
from app.routing.deterministic import check_simple_safety_veto


class OnnxCosineGate:
    """Single INT8 ONNX BGE-small Cosine-Prototype classifier outputting (embedding[384], logits[2])."""

    def __init__(self, model_dir: Path, intra_threads: int = 2) -> None:
        self._dir = model_dir
        self._intra_threads = intra_threads
        self._sess: ort.InferenceSession | None = None
        self._tok: Tokenizer | None = None
        self._max_len: int = 96
        self._threshold: float = 0.65
        self._load_error: str | None = None

    def is_available(self) -> bool:
        return self._ensure_loaded()

    def _ensure_loaded(self) -> bool:
        if self._sess is not None and self._tok is not None:
            return True
        if self._load_error is not None:
            return False
        try:
            onnx_path = self._dir / "model_int8.onnx"
            tok_path = self._dir / "tokenizer.json"
            cfg_path = self._dir / "router_config.json"
            if not onnx_path.exists() or not tok_path.exists():
                raise FileNotFoundError(f"Missing ONNX gate artifacts in {self._dir}")

            if cfg_path.exists():
                cfg = json.loads(cfg_path.read_text(encoding="utf-8"))
                self._max_len = int(cfg.get("max_len", 96))
                self._threshold = float(cfg.get("threshold", 0.65))

            so = ort.SessionOptions()
            so.intra_op_num_threads = self._intra_threads
            so.inter_op_num_threads = 1
            so.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL

            self._sess = ort.InferenceSession(str(onnx_path), sess_options=so, providers=["CPUExecutionProvider"])
            self._tok = Tokenizer.from_file(str(tok_path))
            self._tok.enable_truncation(max_length=self._max_len)
            self._tok.no_padding()
            return True
        except Exception as exc:
            self._load_error = f"{type(exc).__name__}: {exc}"
            return False

    def embed(self, text: str) -> np.ndarray | None:
        """Return L2-normalized 384-d BGE-small embedding from the local ONNX session."""
        if not self._ensure_loaded():
            return None
        assert self._sess is not None and self._tok is not None
        enc = self._tok.encode(text, add_special_tokens=True)
        input_ids = np.array([enc.ids], dtype=np.int64)
        attention_mask = np.ones_like(input_ids, dtype=np.int64)
        emb, _ = self._sess.run(None, {"input_ids": input_ids, "attention_mask": attention_mask})
        vec = emb[0].astype(np.float32)
        norm = float(np.linalg.norm(vec))
        return vec / max(norm, 1e-9)

    def predict_positive_prob(self, text: str) -> tuple[float, float]:
        """Return (positive_class_prob, latency_ms)."""
        if not self._ensure_loaded():
            return 0.0, 0.0
        assert self._sess is not None and self._tok is not None
        t0 = time.perf_counter()
        enc = self._tok.encode(text, add_special_tokens=True)
        input_ids = np.array([enc.ids], dtype=np.int64)
        attention_mask = np.ones_like(input_ids, dtype=np.int64)

        _, logits = self._sess.run(None, {"input_ids": input_ids, "attention_mask": attention_mask})
        shifted = logits - np.max(logits, axis=-1, keepdims=True)
        exp_l = np.exp(shifted)
        probs = exp_l / np.sum(exp_l, axis=-1, keepdims=True)
        p_pos = float(probs[0, 1])
        return round(p_pos, 4), round((time.perf_counter() - t0) * 1000.0, 1)


class LocalGateBundle:
    """Runs kairo-embed-simple-gate and kairo-embed-web-gate concurrently with <0.2ms safety veto."""

    def __init__(
        self,
        simple_gate: OnnxCosineGate,
        web_gate: OnnxCosineGate,
        simple_threshold: float = 0.65,
        web_threshold: float = 0.65,
    ) -> None:
        self._simple = simple_gate
        self._web = web_gate
        self._simple_thresh = simple_threshold
        self._web_thresh = web_threshold
        self._pool = concurrent.futures.ThreadPoolExecutor(max_workers=2)

    def is_loaded(self) -> bool:
        return self._simple.is_available() and self._web.is_available()

    def embed_text(self, text: str) -> np.ndarray | None:
        return self._simple.embed(text)

    def warmup(self) -> bool:
        s_ok = self._simple.is_available()
        w_ok = self._web.is_available()
        if s_ok:
            self._simple.predict_positive_prob("hello")
        if w_ok:
            self._web.predict_positive_prob("hello")
        return s_ok and w_ok

    def evaluate(self, query: str, stt: STTTelemetry | None = None) -> EmbeddingGateScores:
        s_ok = self._simple.is_available()
        w_ok = self._web.is_available()
        if not (s_ok and w_ok):
            return EmbeddingGateScores(gates_loaded=False)

        f_s = self._pool.submit(self._simple.predict_positive_prob, query)
        f_w = self._pool.submit(self._web.predict_positive_prob, query)
        p_simple, lat_s = f_s.result()
        p_web, lat_w = f_w.result()

        veto = check_simple_safety_veto(query, stt=stt)
        simple_passed = (p_simple >= self._simple_thresh) and (p_web < 0.15) and (veto is None)
        web_triggered = p_web >= self._web_thresh

        return EmbeddingGateScores(
            p_simple=p_simple,
            p_web=p_web,
            simple_latency_ms=lat_s,
            web_latency_ms=lat_w,
            simple_passed=simple_passed,
            web_triggered=web_triggered,
            safety_veto_reason=veto,
            gates_loaded=True,
        )

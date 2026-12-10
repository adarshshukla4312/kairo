"""One-time helper to export gated meta-llama/Llama-Prompt-Guard-2-22M to INT8 ONNX.

Usage (requires HF_TOKEN with approved Llama Community License):
    python scripts/export_prompt_guard_onnx.py
"""
from __future__ import annotations

import shutil
import subprocess
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
OUT_DIR = BACKEND_DIR / "model_cache" / "prompt-guard-2-22m"


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    tmp_dir = OUT_DIR / "_fp32"
    cmd = [
        sys.executable,
        "-m",
        "optimum.exporters.onnx",
        "--model",
        "meta-llama/Llama-Prompt-Guard-2-22M",
        "--task",
        "text-classification",
        str(tmp_dir),
    ]
    print("Running:", " ".join(cmd))
    subprocess.check_call(cmd)

    from onnxruntime.quantization import QuantType, quantize_dynamic

    raw_quant = OUT_DIR / "_raw_quant.onnx"
    quantize_dynamic(
        model_input=str(tmp_dir / "model.onnx"),
        model_output=str(raw_quant),
        weight_type=QuantType.QUInt8,
    )
    _quantize_word_embeddings_uint8(raw_quant, OUT_DIR / "model_quant.onnx")
    raw_quant.unlink(missing_ok=True)
    shutil.copy2(tmp_dir / "tokenizer.json", OUT_DIR / "tokenizer.json")
    shutil.rmtree(tmp_dir, ignore_errors=True)
    print(f"Exported quantized Prompt Guard to {OUT_DIR}")
    return 0


def _quantize_word_embeddings_uint8(src: Path, dst: Path) -> None:
    """Compress the 128k DeBERTa FP32 word embedding table to per-row uint8 (~84 MB total)."""
    import numpy as np
    import onnx
    from onnx import TensorProto, helper, numpy_helper

    m = onnx.load(str(src))
    tname = "m.deberta.embeddings.word_embeddings.weight"
    imap = {t.name: t for t in m.graph.initializer}
    if tname not in imap:
        shutil.copy2(src, dst)
        return
    w = numpy_helper.to_array(imap[tname]).astype(np.float32)
    w_min = np.min(w, axis=1, keepdims=True)
    scale = (np.maximum(np.max(w, axis=1, keepdims=True) - w_min, 1e-8) / 255.0).astype(np.float32)
    w_q = np.clip(np.round((w - w_min) / scale), 0, 255).astype(np.uint8)
    m.graph.initializer.remove(imap[tname])
    m.graph.initializer.extend([
        numpy_helper.from_array(w_q, name=tname + "_u8"),
        numpy_helper.from_array(scale, name=tname + "_scale"),
        numpy_helper.from_array(w_min.astype(np.float32), name=tname + "_min"),
    ])
    new_nodes = []
    for n in m.graph.node:
        if n.op_type == "Gather" and n.input[0] == tname:
            o, idx = n.output[0], n.input[1]
            new_nodes.extend([
                helper.make_node("Gather", inputs=[tname + "_u8", idx], outputs=[o + "_u8"], axis=0),
                helper.make_node("Cast", inputs=[o + "_u8"], outputs=[o + "_f"], to=TensorProto.FLOAT),
                helper.make_node("Gather", inputs=[tname + "_scale", idx], outputs=[o + "_sc"], axis=0),
                helper.make_node("Mul", inputs=[o + "_f", o + "_sc"], outputs=[o + "_scaled"]),
                helper.make_node("Gather", inputs=[tname + "_min", idx], outputs=[o + "_mn"], axis=0),
                helper.make_node("Add", inputs=[o + "_scaled", o + "_mn"], outputs=[o]),
            ])
        else:
            new_nodes.append(n)
    del m.graph.node[:]
    m.graph.node.extend(new_nodes)
    onnx.checker.check_model(m)
    onnx.save(m, str(dst))


if __name__ == "__main__":
    raise SystemExit(main())

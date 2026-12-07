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

    quantize_dynamic(
        model_input=str(tmp_dir / "model.onnx"),
        model_output=str(OUT_DIR / "model_quant.onnx"),
        weight_type=QuantType.QUInt8,
    )
    shutil.copy2(tmp_dir / "tokenizer.json", OUT_DIR / "tokenizer.json")
    shutil.rmtree(tmp_dir, ignore_errors=True)
    print(f"Exported quantized Prompt Guard to {OUT_DIR}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

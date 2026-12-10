"""Download and extract KAIRO Stage-0 ONNX model_cache bundle from GitHub Releases."""
from __future__ import annotations

import argparse
import os
import shutil
import tarfile
import tempfile
import urllib.request
from pathlib import Path

DEFAULT_URL = os.getenv(
    "KAIRO_MODEL_CACHE_URL",
    "https://github.com/adarshshukla4312/kairo/releases/download/v1.1.0/kairo-model-cache-v1.1.0.tar.gz",
)
REQUIRED_FILES = (
    "kairo-embed-simple-gate/model_int8.onnx",
    "kairo-embed-web-gate/model_int8.onnx",
    "prompt-guard-2-22m/model_quant.onnx",
)


def is_complete(dest: Path) -> bool:
    return all((dest / rel).is_file() for rel in REQUIRED_FILES)


def download_and_extract(url: str, dest: Path) -> None:
    dest.mkdir(parents=True, exist_ok=True)
    if is_complete(dest):
        print(f"[fetch-models] Model cache already complete in {dest}")
        return

    print(f"[fetch-models] Downloading ONNX model cache from {url} ...")
    with tempfile.TemporaryDirectory() as tmpdir:
        archive_path = Path(tmpdir) / "model_cache.tar.gz"
        req = urllib.request.Request(url, headers={"User-Agent": "KAIRO-Setup/1.0"})
        with urllib.request.urlopen(req, timeout=300) as resp, archive_path.open("wb") as out:
            shutil.copyfileobj(resp, out, length=1024 * 1024)

        with tarfile.open(archive_path, "r:gz") as tf:
            # Safe extraction rejecting absolute paths or parent escapes
            base = dest.resolve()
            for member in tf.getmembers():
                target = (base / member.name).resolve()
                if not target.is_relative_to(base):
                    raise ValueError(f"Unsafe archive entry path: {member.name}")
            tf.extractall(base)

    if not is_complete(dest):
        raise RuntimeError(f"Archive extracted to {dest} but expected ONNX files are still missing.")
    print(f"[fetch-models] Ready: {dest}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Fetch KAIRO Stage-0 ONNX model weights.")
    parser.add_argument("--url", default=DEFAULT_URL, help="Tarball URL for model_cache")
    parser.add_argument(
        "--dest",
        type=Path,
        default=Path(__file__).resolve().parent.parent / "model_cache",
        help="Destination model_cache directory",
    )
    args = parser.parse_args()
    download_and_extract(args.url, args.dest)


if __name__ == "__main__":
    main()

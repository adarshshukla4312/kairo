"""Build standalone GitHub Release artifacts (`kairo-model-cache` + `kairo-standalone` bundle)."""
from __future__ import annotations

import argparse
import hashlib
import shutil
import subprocess
import sys
import tarfile
import zipfile
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
RELEASE_DIR = ROOT_DIR / "release_build"

IGNORE_SOURCE = shutil.ignore_patterns(
    ".git",
    ".env",
    ".env.*",
    ".venv",
    "venv",
    "__pycache__",
    "*.pyc",
    ".pytest_cache",
    ".ruff_cache",
    ".mypy_cache",
    "node_modules",
    ".vite",
    "*.db",
    "*.sqlite",
    "*.sqlite3",
    "*.log",
    ".impeccable",
    "release_build",
    "embedding_training",
)

WHEEL_PLATFORMS: tuple[tuple[tuple[str, ...], str], ...] = (
    (("win_amd64",), "311"),
    (("win_amd64",), "312"),
    (("manylinux_2_28_x86_64", "manylinux_2_17_x86_64", "manylinux2014_x86_64"), "311"),
    (("manylinux_2_28_x86_64", "manylinux_2_17_x86_64", "manylinux2014_x86_64"), "312"),
    (("macosx_15_0_arm64", "macosx_14_0_arm64", "macosx_12_0_arm64", "macosx_11_0_arm64"), "311"),
    (("macosx_15_0_arm64", "macosx_14_0_arm64", "macosx_12_0_arm64", "macosx_11_0_arm64"), "312"),
)

RUN_BAT = r"""@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

if not exist ".env" if exist ".env.example" (
  copy /Y ".env.example" ".env" >nul
  echo [KAIRO] Created .env from .env.example. Add your API keys before running live cloud queries.
)

set "VENV_PY=Kiaro\backend\.venv\Scripts\python.exe"
if not exist "%VENV_PY%" (
  echo [KAIRO] Creating local Python virtualenv...
  where py >nul 2>nul
  if !errorlevel! equ 0 (
    py -3.12 -m venv Kiaro\backend\.venv 2>nul || py -3.11 -m venv Kiaro\backend\.venv 2>nul || python -m venv Kiaro\backend\.venv
  ) else (
    python -m venv Kiaro\backend\.venv
  )
  if errorlevel 1 (
    echo [KAIRO] ERROR: Python 3.11 or 3.12 is required. Install Python or run via Docker: docker build -t kairo .
    pause
    exit /b 1
  )
  echo [KAIRO] Installing dependencies from bundled offline wheelhouse...
  "%VENV_PY%" -m pip install --no-index --find-links Kiaro\backend\wheels -r Kiaro\backend\requirements-prod.txt
  if errorlevel 1 (
    echo [KAIRO] Falling back to PyPI for your exact Python version...
    "%VENV_PY%" -m pip install -r Kiaro\backend\requirements.txt
  )
)

echo [KAIRO] Launching Control Room UI and API at http://127.0.0.1:8000
cd Kiaro\backend
"%VENV_PY%" -m uvicorn app.main:app --host 127.0.0.1 --port 8000
"""

RUN_SH = """#!/usr/bin/env bash
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

if [ ! -f ".env" ] && [ -f ".env.example" ]; then
  cp ".env.example" ".env"
  echo "[KAIRO] Created .env from .env.example. Add your API keys before running live cloud queries."
fi

BACKEND_DIR="$ROOT_DIR/Kiaro/backend"
VENV_PY="$BACKEND_DIR/.venv/bin/python"

if [ ! -x "$VENV_PY" ]; then
  PY_BIN=""
  for cand in python3.12 python3.11 python3; do
    if command -v "$cand" >/dev/null 2>&1; then
      PY_BIN="$cand"
      break
    fi
  done
  if [ -z "$PY_BIN" ]; then
    echo "[KAIRO] ERROR: Python 3.11+ required (or run: docker build -t kairo . && docker run -p 10000:10000 --env-file .env kairo)"
    exit 1
  fi
  echo "[KAIRO] Creating virtualenv with $PY_BIN..."
  "$PY_BIN" -m venv "$BACKEND_DIR/.venv"
  echo "[KAIRO] Installing dependencies from bundled wheelhouse..."
  if ! "$VENV_PY" -m pip install --no-index --find-links "$BACKEND_DIR/wheels" -r "$BACKEND_DIR/requirements-prod.txt"; then
    echo "[KAIRO] Falling back to PyPI for your platform/Python version..."
    "$VENV_PY" -m pip install -r "$BACKEND_DIR/requirements.txt"
  fi
fi

echo "[KAIRO] Launching Control Room UI and API at http://127.0.0.1:${PORT:-8000}"
cd "$BACKEND_DIR"
exec "$VENV_PY" -m uvicorn app.main:app --host 127.0.0.1 --port "${PORT:-8000}"
"""


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        while chunk := f.read(1024 * 1024):
            h.update(chunk)
    return h.hexdigest()


def build_model_tarball(model_cache: Path, out_tar: Path) -> Path:
    print(f"[release] Building {out_tar.name} from {model_cache} ...")
    with tarfile.open(out_tar, "w:gz") as tf:
        for item in sorted(model_cache.rglob("*")):
            if item.is_file():
                rel = item.relative_to(model_cache)
                tf.add(item, arcname=str(rel))
    return out_tar


def prod_requirements() -> list[str]:
    req_file = ROOT_DIR / "Kiaro" / "backend" / "requirements.txt"
    return [
        line.strip()
        for line in req_file.read_text(encoding="utf-8").splitlines()
        if line.strip() and not line.strip().startswith(("#", "pytest", "ruff"))
    ]


def download_wheels(wheels_dir: Path, python_exe: Path) -> None:
    wheels_dir.mkdir(parents=True, exist_ok=True)
    reqs = prod_requirements()
    for plats, pyver in WHEEL_PLATFORMS:
        print(f"[release] Downloading wheels for {plats[0]} cp{pyver} ...")
        plat_flags: list[str] = []
        for plat in plats:
            plat_flags.extend(("--platform", plat))
        cmd = [
            str(python_exe),
            "-m",
            "pip",
            "download",
            "--quiet",
            "--only-binary=:all:",
            *plat_flags,
            "--python-version",
            pyver,
            "-d",
            str(wheels_dir),
            *reqs,
        ]
        subprocess.run(cmd, check=True)


def seed_rag_db(stage_root: Path, python_exe: Path) -> None:
    backend_dir = stage_root / "Kiaro" / "backend"
    code = (
        f"import sys; from pathlib import Path; "
        f"sys.path.insert(0, r'{backend_dir}'); "
        f"from app.routing.embedding_gates import LocalGateBundle, OnnxCosineGate; "
        f"from app.rag.store import LocalRAGStore; "
        f"mc = Path(r'{backend_dir / 'model_cache'}'); "
        f"gb = LocalGateBundle(OnnxCosineGate(mc/'kairo-embed-simple-gate'), OnnxCosineGate(mc/'kairo-embed-web-gate')); "
        f"gb.warmup(); "
        f"LocalRAGStore(Path(r'{backend_dir / 'trace_data' / 'rag.db'}'), embed_fn=gb.embed_text)"
    )
    subprocess.run([str(python_exe), "-c", code], check=True)


def build_standalone_zip(
    out_zip: Path, wheels_dir: Path, python_exe: Path, tag: str
) -> Path:
    stage = RELEASE_DIR / f"kairo-standalone-{tag}"
    if stage.exists():
        shutil.rmtree(stage)
    stage.mkdir(parents=True)

    for rel in ("README.md", "Dockerfile", ".dockerignore", ".env.example"):
        src = ROOT_DIR / rel
        if src.is_file():
            shutil.copy2(src, stage / rel)

    frontend_src = ROOT_DIR / "Kiaro" / "frontend"
    dist_src = frontend_src / "dist"
    if not (dist_src / "index.html").is_file():
        raise RuntimeError(f"Frontend dist/ missing at {dist_src}; run npm run build first.")

    shutil.copytree(frontend_src, stage / "Kiaro" / "frontend", ignore=IGNORE_SOURCE)
    shutil.copytree(ROOT_DIR / "Kiaro" / "backend" / "app", stage / "Kiaro" / "backend" / "app", ignore=IGNORE_SOURCE)
    shutil.copytree(ROOT_DIR / "Kiaro" / "backend" / "data", stage / "Kiaro" / "backend" / "data", ignore=IGNORE_SOURCE)
    shutil.copytree(ROOT_DIR / "Kiaro" / "backend" / "scripts", stage / "Kiaro" / "backend" / "scripts", ignore=IGNORE_SOURCE)
    shutil.copytree(ROOT_DIR / "Kiaro" / "backend" / "model_cache", stage / "Kiaro" / "backend" / "model_cache", ignore=IGNORE_SOURCE)
    shutil.copytree(wheels_dir, stage / "Kiaro" / "backend" / "wheels")

    for fname in ("requirements.txt", "pyproject.toml"):
        shutil.copy2(ROOT_DIR / "Kiaro" / "backend" / fname, stage / "Kiaro" / "backend" / fname)
    (stage / "Kiaro" / "backend" / "requirements-prod.txt").write_text(
        "\n".join(prod_requirements()) + "\n", encoding="utf-8"
    )
    for fname in ("docker-compose.yml", "DESIGN.md", "GLOSSARY.md", "CODING_STANDARDS.md"):
        src = ROOT_DIR / "Kiaro" / fname
        if src.is_file():
            shutil.copy2(src, stage / "Kiaro" / fname)

    seed_rag_db(stage, python_exe)

    (stage / "run-kairo.bat").write_text(RUN_BAT, encoding="utf-8")
    sh = stage / "run-kairo.sh"
    sh.write_text(RUN_SH, encoding="utf-8", newline="\n")

    print(f"[release] Compressing {out_zip.name} ...")
    with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for item in sorted(stage.rglob("*")):
            if item.is_file():
                arc = f"kairo-standalone-{tag}/" + item.relative_to(stage).as_posix()
                zinfo = zipfile.ZipInfo.from_file(item, arcname=arc)
                if item.name == "run-kairo.sh":
                    # Preserve POSIX executable bit cleanly when extracted on macOS/Linux
                    zinfo.external_attr = 0o755 << 16
                with item.open("rb") as f:
                    zf.writestr(zinfo, f.read(), compress_type=zipfile.ZIP_DEFLATED)

    return out_zip


def main() -> None:
    parser = argparse.ArgumentParser(description="Package KAIRO standalone release artifacts.")
    parser.add_argument("--tag", default="v1.1.0", help="Release tag version")
    args = parser.parse_args()

    RELEASE_DIR.mkdir(parents=True, exist_ok=True)
    python_exe = ROOT_DIR / "Kiaro" / "backend" / ".venv" / "Scripts" / "python.exe"
    if not python_exe.is_file():
        python_exe = Path(sys.executable)

    wheels_dir = RELEASE_DIR / "wheels_all"
    download_wheels(wheels_dir, python_exe)

    model_tar = build_model_tarball(
        ROOT_DIR / "Kiaro" / "backend" / "model_cache",
        RELEASE_DIR / f"kairo-model-cache-{args.tag}.tar.gz",
    )
    standalone_zip = build_standalone_zip(
        RELEASE_DIR / f"kairo-standalone-{args.tag}.zip",
        wheels_dir,
        python_exe,
        args.tag,
    )

    sums = "\n".join(
        f"{sha256_file(p)}  {p.name}" for p in (standalone_zip, model_tar)
    ) + "\n"
    (RELEASE_DIR / f"SHA256SUMS-{args.tag}.txt").write_text(sums, encoding="utf-8")

    for p in (standalone_zip, model_tar, RELEASE_DIR / f"SHA256SUMS-{args.tag}.txt"):
        mb = round(p.stat().st_size / (1024 * 1024), 2)
        print(f"[release] Ready: {p} ({mb} MB)")


if __name__ == "__main__":
    main()

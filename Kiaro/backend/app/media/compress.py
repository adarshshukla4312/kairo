"""Adaptive VLM image compression with EXIF stripping."""
from __future__ import annotations

import base64
import io
import re

from PIL import Image, ImageOps

from app.contracts import ImageProfile

_FINE_TEXT_CUE_RE = re.compile(
    r"\b(read|label|text|written|ingredients?|dosage|mg|ml|expiry|expired|fine\s+print|code|equation|math|number|price|menu|sign)\b",
    re.IGNORECASE,
)

PROFILE_SPECS: dict[ImageProfile, tuple[int, int]] = {
    "none": (0, 0),
    "small_vision_fast": (512, 74),
    "small_vision_text": (768, 82),
    "large_vision_hq": (1024, 84),
}


def pick_image_profile(is_large_vision: bool, query_text: str) -> ImageProfile:
    if is_large_vision:
        return "large_vision_hq"
    if _FINE_TEXT_CUE_RE.search(query_text):
        return "small_vision_text"
    return "small_vision_fast"


def compress_image_for_vlm(raw_bytes: bytes, profile: ImageProfile) -> tuple[str, dict[str, int]]:
    """Resize preserving aspect ratio, strip EXIF, and encode lean JPEG data URI."""
    if profile == "none":
        raise ValueError("Cannot compress image with profile='none'")
    max_edge, quality = PROFILE_SPECS[profile]
    img = ImageOps.exif_transpose(Image.open(io.BytesIO(raw_bytes))).convert("RGB")
    orig_w, orig_h = img.size
    img.thumbnail((max_edge, max_edge), Image.Resampling.LANCZOS)

    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=quality, optimize=True, progressive=False)
    out_bytes = buf.getvalue()
    data_uri = "data:image/jpeg;base64," + base64.b64encode(out_bytes).decode("ascii")
    meta = {
        "orig_w": orig_w,
        "orig_h": orig_h,
        "sent_w": img.width,
        "sent_h": img.height,
        "raw_kb": max(1, round(len(raw_bytes) / 1024)),
        "sent_kb": max(1, round(len(out_bytes) / 1024)),
    }
    return data_uri, meta

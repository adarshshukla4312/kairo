"""Thread-safe ephemeral TTL media store for pre-captured Voice+Video frames."""
from __future__ import annotations

import threading
import time
import uuid


class MediaStore:
    def __init__(self, ttl_seconds: float = 600.0) -> None:
        self._ttl = ttl_seconds
        self._lock = threading.Lock()
        self._items: dict[str, tuple[bytes, float]] = {}

    def put(self, raw_bytes: bytes) -> str:
        media_id = uuid.uuid4().hex[:16]
        now = time.monotonic()
        with self._lock:
            self._evict_locked(now)
            self._items[media_id] = (raw_bytes, now + self._ttl)
        return media_id

    def get(self, media_id: str) -> bytes | None:
        now = time.monotonic()
        with self._lock:
            self._evict_locked(now)
            entry = self._items.get(media_id)
            if entry is None:
                return None
            return entry[0]

    def _evict_locked(self, now: float) -> None:
        expired = [k for k, (_, exp) in self._items.items() if exp <= now]
        for k in expired:
            del self._items[k]

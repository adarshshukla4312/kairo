"""Thread-safe SQLite store for KAIRO TelemetryTrace persistence."""
from __future__ import annotations

import json
import sqlite3
import threading
from pathlib import Path
from typing import Any

from app.contracts import TelemetryTrace


class TraceStore:
    def __init__(self, db_path: Path) -> None:
        self._db_path = db_path
        self._db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self._db_path), check_same_thread=False)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_schema(self) -> None:
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS traces (
                    trace_id TEXT PRIMARY KEY,
                    created_at TEXT NOT NULL,
                    query TEXT NOT NULL,
                    plan TEXT NOT NULL,
                    stop_reason TEXT NOT NULL,
                    wall_ms REAL NOT NULL,
                    under_sla INTEGER NOT NULL,
                    blocked INTEGER NOT NULL,
                    calibrated_conf REAL NOT NULL,
                    total_equiv_usd REAL NOT NULL,
                    payload_json TEXT NOT NULL
                )
                """
            )
            conn.commit()

    def save(self, trace: TelemetryTrace) -> None:
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO traces (
                    trace_id, created_at, query, plan, stop_reason,
                    wall_ms, under_sla, blocked, calibrated_conf, total_equiv_usd, payload_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    trace.trace_id,
                    trace.created_at,
                    trace.query,
                    trace.plan.value,
                    trace.stop_reason,
                    trace.wall_ms,
                    int(trace.under_sla),
                    int(trace.blocked),
                    trace.confidence.calibrated,
                    trace.cost.total_equiv_usd,
                    trace.model_dump_json(),
                ),
            )
            conn.commit()

    def list_recent(self, limit: int = 30) -> list[dict[str, Any]]:
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                """
                SELECT trace_id, created_at, query, plan, stop_reason, wall_ms, under_sla, blocked, calibrated_conf, total_equiv_usd
                FROM traces
                ORDER BY created_at DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()
            return [dict(r) for r in rows]

    def get(self, trace_id: str) -> TelemetryTrace | None:
        with self._lock, self._connect() as conn:
            row = conn.execute("SELECT payload_json FROM traces WHERE trace_id = ?", (trace_id,)).fetchone()
            if row is None:
                return None
            return TelemetryTrace.model_validate(json.loads(row["payload_json"]))

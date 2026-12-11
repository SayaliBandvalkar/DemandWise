"""SQLite audit trail and compliance governance for DemandWise.

Persists an append-only, hash-chained log of:
- Dataset ingestion & schema validation
- Forecasting model executions & accuracy metrics
- Hierarchical reconciliation runs & coherence verification
- Inventory simulation decisions & policy scenarios

Hash chaining (hash_version 2)
------------------------------
Every record stores ``prev_hash`` (the ``record_hash`` of the record before it)
and a full SHA-256 ``record_hash`` computed over a canonical JSON encoding of::

    [prev_hash, timestamp, event_type, action, status, actor, details_json]

Changing, deleting, inserting or reordering any record therefore breaks the
link to every later record, which :meth:`AuditLogger.verify_chain` detects.
Deleting records from the *end* of the log is detected through SQLite's
AUTOINCREMENT counter (``sqlite_sequence``).

Limits: anyone with write access to the database file can rewrite the whole
chain consistently. To make that detectable too, periodically record the
``head_hash`` returned by :meth:`AuditLogger.verify_chain` somewhere outside
the database (e.g. a release note, ticket or separate system).

Legacy records (hash_version 1)
-------------------------------
Records written before chaining was introduced carry a truncated (16 hex)
SHA-256 of ``timestamp|event_type|action|details`` and no ``prev_hash``. They
are kept unchanged and verified individually; the first chained record links
to the last legacy record's hash.
"""

from __future__ import annotations

import hashlib
import json
import os
import sqlite3
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
import pandas as pd

LEGACY_HASH_VERSION = 1
CHAINED_HASH_VERSION = 2
GENESIS_HASH = "0" * 64
MAX_REPORTED_ISSUES = 50


def canonical_details_json(details: Dict[str, Any]) -> str:
    """Deterministic JSON encoding of a details payload (as stored and hashed)."""
    return json.dumps(details, sort_keys=True, separators=(",", ":"), ensure_ascii=False, default=str)


def compute_chained_hash(
    prev_hash: str,
    timestamp: str,
    event_type: str,
    action: str,
    status: str,
    actor: str,
    details_json: str,
) -> str:
    """SHA-256 over a canonical encoding of the previous hash and every field."""
    payload = json.dumps(
        [prev_hash, timestamp, event_type, action, status, actor, details_json],
        ensure_ascii=False,
        separators=(",", ":"),
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def compute_legacy_hash(timestamp: str, event_type: str, action: str, details_json: str) -> str:
    """Hash format used before chaining (hash_version 1)."""
    details = json.loads(details_json)
    payload = f"{timestamp}|{event_type}|{action}|{json.dumps(details, sort_keys=True)}"
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()[:16]


@dataclass
class AuditRecord:
    """An event entry in the audit database."""

    event_type: str  # 'DATA_INGESTION', 'FORECAST_RUN', 'RECONCILIATION', 'INVENTORY_RUN', ...
    action: str
    details: Dict[str, Any]
    status: str = "SUCCESS"  # 'SUCCESS', 'WARNING', 'ERROR'
    actor: str = "DemandWise_Engine"
    timestamp: str = ""
    prev_hash: str = ""
    record_hash: str = ""
    hash_version: int = CHAINED_HASH_VERSION
    id: Optional[int] = None

    def __post_init__(self):
        if not self.timestamp:
            self.timestamp = datetime.now(timezone.utc).isoformat()


@dataclass
class ChainIssue:
    record_id: Optional[int]
    problem: str


@dataclass
class ChainVerification:
    valid: bool
    total_records: int
    chained_records: int
    legacy_records: int
    head_hash: str
    issues: List[ChainIssue] = field(default_factory=list)
    issues_truncated: bool = False


class AuditLogger:
    """Manages the local SQLite hash-chained audit log database."""

    def __init__(self, db_path: str = "artifacts/demandwise_audit.db"):
        self.db_path = db_path
        os.makedirs(os.path.dirname(self.db_path) or ".", exist_ok=True)
        self._init_db()

    def _connect(self) -> sqlite3.Connection:
        # isolation_level=None: we manage transactions explicitly (BEGIN IMMEDIATE).
        return sqlite3.connect(self.db_path, timeout=30, isolation_level=None)

    def _init_db(self) -> None:
        """Create the schema if needed and migrate older databases in place."""
        conn = self._connect()
        try:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS audit_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    timestamp TEXT NOT NULL,
                    event_type TEXT NOT NULL,
                    action TEXT NOT NULL,
                    status TEXT NOT NULL,
                    actor TEXT NOT NULL,
                    details_json TEXT NOT NULL,
                    record_hash TEXT NOT NULL
                )
                """
            )
            columns = {row[1] for row in conn.execute("PRAGMA table_info(audit_logs)")}
            if "prev_hash" not in columns:
                conn.execute("ALTER TABLE audit_logs ADD COLUMN prev_hash TEXT")
            if "hash_version" not in columns:
                # Existing rows predate chaining → legacy version.
                conn.execute(
                    f"ALTER TABLE audit_logs ADD COLUMN hash_version INTEGER NOT NULL DEFAULT {LEGACY_HASH_VERSION}"
                )
            conn.execute("CREATE INDEX IF NOT EXISTS idx_audit_event_type ON audit_logs(event_type)")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON audit_logs(timestamp)")
        finally:
            conn.close()

    def log_event(
        self,
        event_type: str,
        action: str,
        details: Dict[str, Any],
        status: str = "SUCCESS",
        actor: str = "DemandWise_Engine",
    ) -> AuditRecord:
        """Append an event to the chain.

        Reading the current head and inserting happen inside one IMMEDIATE
        transaction, so concurrent writers cannot fork the chain.
        """
        record = AuditRecord(event_type=event_type, action=action, details=details, status=status, actor=actor)
        details_json = canonical_details_json(details)

        conn = self._connect()
        try:
            conn.execute("BEGIN IMMEDIATE")
            row = conn.execute("SELECT record_hash FROM audit_logs ORDER BY id DESC LIMIT 1").fetchone()
            record.prev_hash = row[0] if row else GENESIS_HASH
            record.record_hash = compute_chained_hash(
                record.prev_hash,
                record.timestamp,
                record.event_type,
                record.action,
                record.status,
                record.actor,
                details_json,
            )
            cur = conn.execute(
                """
                INSERT INTO audit_logs
                    (timestamp, event_type, action, status, actor, details_json, record_hash, prev_hash, hash_version)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    record.timestamp,
                    record.event_type,
                    record.action,
                    record.status,
                    record.actor,
                    details_json,
                    record.record_hash,
                    record.prev_hash,
                    CHAINED_HASH_VERSION,
                ),
            )
            record.id = cur.lastrowid
            conn.execute("COMMIT")
        except Exception:
            conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()
        return record

    def get_recent_logs(self, limit: int = 50, event_type: Optional[str] = None) -> pd.DataFrame:
        """Retrieve recent audit logs as a DataFrame (newest first)."""
        conn = self._connect()
        try:
            query = (
                "SELECT id, timestamp, event_type, action, status, actor, details_json, "
                "record_hash, prev_hash, hash_version FROM audit_logs"
            )
            params: List[Any] = []
            if event_type:
                query += " WHERE event_type = ?"
                params.append(event_type)
            query += " ORDER BY id DESC LIMIT ?"
            params.append(limit)
            df = pd.read_sql_query(query, conn, params=params)
        finally:
            conn.close()
        return df

    def verify_chain(self) -> ChainVerification:
        """Re-verify every record and every link of the chain.

        Detects: modified fields, modified/forged hashes, deleted records (in the
        middle via broken links / id gaps, at the end via sqlite_sequence),
        inserted or reordered records, and legacy-format rows appended after
        chaining began.
        """
        issues: List[ChainIssue] = []
        truncated = False

        def add(record_id: Optional[int], problem: str) -> None:
            nonlocal truncated
            if len(issues) < MAX_REPORTED_ISSUES:
                issues.append(ChainIssue(record_id, problem))
            else:
                truncated = True

        conn = self._connect()
        try:
            rows = conn.execute(
                "SELECT id, timestamp, event_type, action, status, actor, details_json, "
                "record_hash, prev_hash, hash_version FROM audit_logs ORDER BY id"
            ).fetchall()
            seq_row = conn.execute("SELECT seq FROM sqlite_sequence WHERE name = 'audit_logs'").fetchone()
        finally:
            conn.close()

        prev_row_hash = GENESIS_HASH
        prev_id = 0
        seen_chained = False
        chained = legacy = 0

        for rid, ts, et, ac, st, actor, dj, rhash, phash, ver in rows:
            if rid != prev_id + 1:
                missing = f"#{prev_id + 1}" if rid == prev_id + 2 else f"#{prev_id + 1}–#{rid - 1}"
                add(rid, f"Record(s) {missing} missing before this record (deleted?)")

            if ver == CHAINED_HASH_VERSION:
                chained += 1
                seen_chained = True
                if phash != prev_row_hash:
                    add(rid, "Chain link broken: prev_hash does not match the previous record's hash")
                expected = compute_chained_hash(phash or "", ts, et, ac, st, actor, dj)
                if rhash != expected:
                    add(rid, "Record hash mismatch: contents were modified after it was written")
            elif ver == LEGACY_HASH_VERSION:
                legacy += 1
                if seen_chained:
                    add(rid, "Legacy (unchained) record appears after chaining began")
                try:
                    expected = compute_legacy_hash(ts, et, ac, dj)
                except (ValueError, TypeError):
                    expected = None
                if rhash != expected:
                    add(rid, "Legacy record hash mismatch: contents were modified after it was written")
            else:
                add(rid, f"Unknown hash_version {ver!r}")

            prev_row_hash = rhash
            prev_id = rid

        if seq_row is not None and seq_row[0] > prev_id:
            add(
                None,
                f"Highest id ever issued is #{seq_row[0]} but the last record is #{prev_id}: "
                "records were deleted from the end of the log",
            )

        return ChainVerification(
            valid=not issues and not truncated,
            total_records=len(rows),
            chained_records=chained,
            legacy_records=legacy,
            head_hash=prev_row_hash if rows else GENESIS_HASH,
            issues=issues,
            issues_truncated=truncated,
        )

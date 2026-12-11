"""Tests for the hash-chained audit log and its tamper detection."""

from __future__ import annotations

import hashlib
import json
import sqlite3
import threading

import pytest

from demandwise.governance.audit import (
    CHAINED_HASH_VERSION,
    GENESIS_HASH,
    LEGACY_HASH_VERSION,
    AuditLogger,
)


@pytest.fixture
def logger(tmp_path):
    return AuditLogger(db_path=str(tmp_path / "audit.db"))


def _fill(logger: AuditLogger, n: int = 5):
    return [logger.log_event("FORECAST_RUN", f"run {i}", {"i": i, "nested": {"b": 2, "a": 1}}) for i in range(n)]


def _exec(logger: AuditLogger, sql: str, params=()):
    conn = sqlite3.connect(logger.db_path)
    conn.execute(sql, params)
    conn.commit()
    conn.close()


def _problems(result):
    return [(i.record_id, i.problem) for i in result.issues]


def test_records_link_to_previous_hash(logger):
    recs = _fill(logger, 4)
    assert recs[0].prev_hash == GENESIS_HASH
    for prev, cur in zip(recs, recs[1:]):
        assert cur.prev_hash == prev.record_hash
    assert all(len(r.record_hash) == 64 for r in recs)


def test_untampered_chain_verifies(logger):
    recs = _fill(logger, 6)
    result = logger.verify_chain()
    assert result.valid, _problems(result)
    assert result.total_records == 6
    assert result.chained_records == 6
    assert result.legacy_records == 0
    assert result.head_hash == recs[-1].record_hash


def test_empty_log_verifies(logger):
    result = logger.verify_chain()
    assert result.valid
    assert result.total_records == 0
    assert result.head_hash == GENESIS_HASH


@pytest.mark.parametrize(
    "column,value",
    [
        ("details_json", '{"i":99,"nested":{"a":1,"b":2}}'),
        ("action", "something else"),
        ("status", "ERROR"),
        ("actor", "mallory"),
        ("timestamp", "2020-01-01T00:00:00+00:00"),
        ("event_type", "DATA_INGESTION"),
    ],
)
def test_modifying_any_field_is_detected(logger, column, value):
    _fill(logger, 5)
    _exec(logger, f"UPDATE audit_logs SET {column} = ? WHERE id = 3", (value,))
    result = logger.verify_chain()
    assert not result.valid
    assert any(rid == 3 and "hash mismatch" in p for rid, p in _problems(result))


def test_rehashing_a_modified_record_breaks_the_next_link(logger):
    _fill(logger, 5)
    _exec(logger, "UPDATE audit_logs SET action = 'forged', record_hash = ? WHERE id = 3", ("f" * 64,))
    result = logger.verify_chain()
    assert not result.valid
    assert any(rid == 4 and "Chain link broken" in p for rid, p in _problems(result))


def test_deleting_a_middle_record_is_detected(logger):
    _fill(logger, 5)
    _exec(logger, "DELETE FROM audit_logs WHERE id = 3")
    result = logger.verify_chain()
    assert not result.valid
    problems = _problems(result)
    assert any(rid == 4 and "missing" in p for rid, p in problems)
    assert any(rid == 4 and "Chain link broken" in p for rid, p in problems)


def test_deleting_records_at_the_end_is_detected(logger):
    _fill(logger, 5)
    _exec(logger, "DELETE FROM audit_logs WHERE id >= 4")
    result = logger.verify_chain()
    assert not result.valid
    assert any(rid is None and "deleted from the end" in p for rid, p in _problems(result))


def test_downgrading_to_legacy_version_is_detected(logger):
    _fill(logger, 4)
    _exec(logger, "UPDATE audit_logs SET hash_version = ? WHERE id = 4", (LEGACY_HASH_VERSION,))
    result = logger.verify_chain()
    assert not result.valid
    assert any(rid == 4 and "Legacy" in p for rid, p in _problems(result))


def test_concurrent_writers_do_not_fork_the_chain(logger):
    def worker(n):
        for i in range(10):
            logger.log_event("CONCURRENT", f"w{n}-{i}", {"n": n, "i": i})

    threads = [threading.Thread(target=worker, args=(n,)) for n in range(4)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()

    result = logger.verify_chain()
    assert result.valid, _problems(result)
    assert result.total_records == 40


# ---------------------------------------------------------------------------
# Migration of a pre-chaining database
# ---------------------------------------------------------------------------


def _make_legacy_db(path: str, n: int = 3) -> list:
    """Create a database in the old schema/format, as written before chaining."""
    conn = sqlite3.connect(path)
    conn.execute(
        """
        CREATE TABLE audit_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp TEXT NOT NULL, event_type TEXT NOT NULL, action TEXT NOT NULL,
            status TEXT NOT NULL, actor TEXT NOT NULL, details_json TEXT NOT NULL,
            record_hash TEXT NOT NULL
        )
        """
    )
    hashes = []
    for i in range(n):
        ts = f"2025-01-0{i + 1}T00:00:00+00:00"
        details = {"i": i, "z": 1, "a": 2}
        payload = f"{ts}|LEGACY|old {i}|{json.dumps(details, sort_keys=True)}"
        h = hashlib.sha256(payload.encode()).hexdigest()[:16]
        hashes.append(h)
        conn.execute(
            "INSERT INTO audit_logs (timestamp, event_type, action, status, actor, details_json, record_hash) "
            "VALUES (?, 'LEGACY', ?, 'SUCCESS', 'DemandWise_Engine', ?, ?)",
            (ts, f"old {i}", json.dumps(details), h),
        )
    conn.commit()
    conn.close()
    return hashes


def test_legacy_database_is_migrated_and_chain_continues(tmp_path):
    path = str(tmp_path / "legacy.db")
    legacy_hashes = _make_legacy_db(path, 3)

    logger = AuditLogger(db_path=path)
    first_new = logger.log_event("FORECAST_RUN", "after migration", {"x": 1})
    logger.log_event("FORECAST_RUN", "after migration 2", {"x": 2})

    # The first chained record links to the last legacy record.
    assert first_new.prev_hash == legacy_hashes[-1]

    result = logger.verify_chain()
    assert result.valid, _problems(result)
    assert result.legacy_records == 3
    assert result.chained_records == 2

    df = logger.get_recent_logs(limit=10)
    versions = dict(zip(df["id"], df["hash_version"]))
    assert versions[1] == LEGACY_HASH_VERSION and versions[5] == CHAINED_HASH_VERSION


def test_tampered_legacy_record_is_detected(tmp_path):
    path = str(tmp_path / "legacy.db")
    _make_legacy_db(path, 3)
    logger = AuditLogger(db_path=path)
    _exec(logger, "UPDATE audit_logs SET action = 'changed' WHERE id = 2")
    result = logger.verify_chain()
    assert not result.valid
    assert any(rid == 2 and "Legacy record hash mismatch" in p for rid, p in _problems(result))


def test_migration_is_idempotent(tmp_path):
    path = str(tmp_path / "legacy.db")
    _make_legacy_db(path, 2)
    AuditLogger(db_path=path)
    logger = AuditLogger(db_path=path)  # second open must not fail or alter rows
    logger.log_event("X", "y", {})
    assert logger.verify_chain().valid

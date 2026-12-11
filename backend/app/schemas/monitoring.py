"""Pydantic schemas for monitoring, drift detection, and audit logging."""

from __future__ import annotations

from typing import Any, Dict, List, Optional
from pydantic import BaseModel


class DriftResponse(BaseModel):
    series_name: str
    psi_value: float
    psi_alert_level: str  # 'STABLE', 'MODERATE', 'SIGNIFICANT'
    max_tracking_signal: float
    tracking_signal_alert: bool
    summary: str
    tracking_signal_model: str = ""
    tracking_signal_window_days: int = 0


class AuditLogRecordResponse(BaseModel):
    id: int
    timestamp: str
    event_type: str
    action: str
    status: str
    actor: str
    details: Dict[str, Any]
    record_hash: str
    prev_hash: Optional[str] = None
    hash_version: int = 1  # 1 = legacy (unchained), 2 = hash-chained


class AuditChainIssue(BaseModel):
    record_id: Optional[int] = None
    problem: str


class AuditVerificationResponse(BaseModel):
    valid: bool
    total_records: int
    chained_records: int
    legacy_records: int
    head_hash: str
    verified_at: str
    issues: List[AuditChainIssue]
    issues_truncated: bool = False

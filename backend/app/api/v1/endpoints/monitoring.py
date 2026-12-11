"""Data drift monitoring and audit logging endpoints."""

from __future__ import annotations

from typing import List
from fastapi import APIRouter, Depends, Query

from backend.app.core.security import User, get_current_user
from backend.app.schemas.monitoring import AuditLogRecordResponse, AuditVerificationResponse, DriftResponse
from backend.app.services.analytics_service import AnalyticsService

router = APIRouter()


@router.get("/drift", response_model=DriftResponse)
def get_data_drift(series_name: str = Query(default="Total")):
    """Compute Population Stability Index (PSI) and tracking signal bias drift."""
    return AnalyticsService.evaluate_drift(series_name=series_name)


@router.get("/audit", response_model=List[AuditLogRecordResponse])
def get_audit_trail(limit: int = Query(default=50, ge=1, le=200), user: User = Depends(get_current_user)):
    """Fetch the most recent hash-chained audit log records (newest first).

    Account changes (USER_ADMIN) are shown to administrators only.
    """
    records = AnalyticsService.get_audit_logs(limit=limit)
    if user.can("users:manage"):
        return records
    return [r for r in records if r.event_type != "USER_ADMIN"]


@router.get("/audit/verify", response_model=AuditVerificationResponse)
def verify_audit_trail():
    """Recompute every record hash and chain link and report any tampering."""
    return AnalyticsService.verify_audit_chain()

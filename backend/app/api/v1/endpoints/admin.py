"""The admin panel: site-wide switches and an overview. Administrators only (404 for everyone else)."""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from backend.app.core.config import settings as app_settings
from backend.app.core.security import User, require_admin, user_store
from backend.app.services.analytics_service import AnalyticsService
from backend.app.services.data_service import audit_logger

router = APIRouter(dependencies=[Depends(require_admin)])


class SiteSettings(BaseModel):
    allow_signup: bool
    maintenance: bool
    announcement: str


class SiteSettingsUpdate(BaseModel):
    allow_signup: Optional[bool] = None
    maintenance: Optional[bool] = None
    announcement: Optional[str] = Field(default=None, max_length=280)


class AdminOverview(BaseModel):
    users: int
    admins: int
    new_last_7_days: int
    active_last_7_days: int
    failed_sign_ins_24h: int
    sign_ins_24h: int
    audit_records: int
    audit_valid: bool
    version: str
    settings: SiteSettings
    newest_users: List[dict]


def _parse(ts: Optional[str]) -> Optional[datetime]:
    if not ts:
        return None
    try:
        dt = datetime.fromisoformat(str(ts).replace("Z", "+00:00"))
    except ValueError:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


@router.get("/overview", response_model=AdminOverview)
def overview():
    """Counts for the admin panel's front page. Every number comes from the live data."""
    now = datetime.now(timezone.utc)
    week, day = now - timedelta(days=7), now - timedelta(days=1)
    accounts = user_store().list()

    sign_ins = failed = 0
    logs = audit_logger.get_recent_logs(limit=1000, event_type="AUTH")
    for _, row in logs.iterrows():
        when = _parse(row.get("timestamp"))
        if when is None or when < day or row.get("event_type") != "AUTH":
            continue
        if row.get("status") == "WARNING":
            failed += 1
        else:
            sign_ins += 1

    chain = AnalyticsService.verify_audit_chain()
    newest = sorted(accounts, key=lambda a: a["created_at"], reverse=True)[:5]
    return AdminOverview(
        users=len(accounts),
        admins=sum(1 for a in accounts if a["role"] == "admin"),
        new_last_7_days=sum(1 for a in accounts if (_parse(a["created_at"]) or now) >= week),
        active_last_7_days=sum(1 for a in accounts if (_parse(a["last_login_at"]) or week - timedelta(1)) >= week),
        failed_sign_ins_24h=failed,
        sign_ins_24h=sign_ins,
        audit_records=chain.total_records,
        audit_valid=chain.valid,
        version=app_settings.app_version,
        settings=SiteSettings(**user_store().settings()),
        newest_users=newest,
    )


@router.get("/settings", response_model=SiteSettings)
def get_settings():
    return SiteSettings(**user_store().settings())


@router.patch("/settings", response_model=SiteSettings)
def update_settings(req: SiteSettingsUpdate):
    """Turn sign-up or maintenance mode on or off, or set the announcement banner."""
    changes = {k: v for k, v in req.model_dump().items() if v is not None}
    if "announcement" in changes:
        changes["announcement"] = str(changes["announcement"]).strip()
    if not changes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Nothing to change.")
    saved = user_store().update_settings(**changes)
    audit_logger.log_event(
        event_type="USER_ADMIN",
        action="Changed site settings (" + ", ".join(sorted(changes)) + ")",
        details={"changes": json.loads(json.dumps(changes))},
    )
    return SiteSettings(**saved)


class SignOutResult(BaseModel):
    signed_out: int


@router.post("/sign-out-everyone", response_model=SignOutResult)
def sign_out_everyone(admin: User = Depends(require_admin)):
    """End every session except your own."""
    count = user_store().sign_out(keep=admin.username)
    audit_logger.log_event(
        event_type="USER_ADMIN",
        action=f"Signed out everyone else ({count} accounts)",
        details={"count": count},
    )
    return SignOutResult(signed_out=count)

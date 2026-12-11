"""End-to-end planning workflow: progress from data intake to a recorded decision."""

from __future__ import annotations

from typing import List, Literal, Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from backend.app.core.security import User, get_current_user
from backend.app.services.data_service import DataService, audit_logger

router = APIRouter()

# (key, title, audit event that completes the step)
STEPS = [
    ("data", "Load and check the data", "DATA_INGESTION"),
    ("forecast", "Forecast demand", "FORECAST_RUN"),
    ("reconcile", "Make the forecasts add up", "RECONCILIATION"),
    ("uncertainty", "Check the forecast ranges", "CALIBRATION"),
    ("inventory", "Compare stock policies", "INVENTORY_RUN"),
    ("decision", "Approve a stock policy", "DECISION"),
]


class WorkflowStep(BaseModel):
    key: str
    title: str
    done: bool
    last_at: Optional[str] = None
    last_by: Optional[str] = None
    last_action: Optional[str] = None


class WorkflowStatus(BaseModel):
    steps: List[WorkflowStep]
    completed: int
    since: Optional[str] = None  # when the current dataset was loaded, if recorded


class DecisionRequest(BaseModel):
    sku_id: str = Field(min_length=1, max_length=60)
    store_id: str = Field(min_length=1, max_length=60)
    policy: Literal["Baseline", "Forecast Driven", "Uncertainty Aware"]
    target_service_level: float = Field(ge=0.5, le=0.999)
    total_cost: float = Field(ge=0)
    fill_rate_pct: float = Field(ge=0, le=100)
    note: str = Field(default="", max_length=500)


class DecisionResponse(BaseModel):
    id: int
    timestamp: str
    actor: str
    action: str


@router.get("/status", response_model=WorkflowStatus)
def workflow_status():
    """Which planning steps have been done for the current dataset, when and by whom."""
    logs = audit_logger.get_recent_logs(limit=1000)  # newest first
    ok = logs[logs["status"] == "SUCCESS"] if not logs.empty else logs

    ingest = ok[ok["event_type"] == "DATA_INGESTION"] if not ok.empty else ok
    since_id = int(ingest.iloc[0]["id"]) if not ingest.empty else 0
    since = str(ingest.iloc[0]["timestamp"]) if not ingest.empty else None

    try:
        data_ok = bool(DataService.validate_current_dataset()["is_valid"])
    except Exception:
        data_ok = False

    steps: List[WorkflowStep] = []
    for key, title, event in STEPS:
        if key == "data":
            last = ingest.iloc[0] if not ingest.empty else None
            done = data_ok
        else:
            rows = ok[(ok["event_type"] == event) & (ok["id"] > since_id)] if not ok.empty else ok
            last = rows.iloc[0] if not rows.empty else None
            done = last is not None
        steps.append(
            WorkflowStep(
                key=key,
                title=title,
                done=done,
                last_at=str(last["timestamp"]) if last is not None else None,
                last_by=str(last["actor"]) if last is not None else None,
                last_action=str(last["action"]) if last is not None else None,
            )
        )
    return WorkflowStatus(steps=steps, completed=sum(s.done for s in steps), since=since)


@router.post("/decisions", response_model=DecisionResponse)
def record_decision(req: DecisionRequest, user: User = Depends(get_current_user)):
    """Approve a stock policy for one product in one store. Recorded in the audit trail."""
    record = audit_logger.log_event(
        event_type="DECISION",
        action=f"Approved the {req.policy} policy for {req.sku_id} at {req.store_id}",
        details={
            "sku_id": req.sku_id,
            "store_id": req.store_id,
            "policy": req.policy,
            "target_service_level": req.target_service_level,
            "expected_total_cost": round(req.total_cost, 2),
            "expected_fill_rate_pct": round(req.fill_rate_pct, 2),
            "note": req.note.strip(),
            "approved_by": user.username,
        },
    )
    return DecisionResponse(id=record.id or 0, timestamp=record.timestamp, actor=record.actor, action=record.action)

"""Master API v1 router mounting all functional domain endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from backend.app.core.config import settings
from backend.app.core.security import get_current_user

from backend.app.api.v1.endpoints import (
    admin,
    auth,
    datasets,
    evaluations,
    forecasts,
    hierarchy,
    inventory,
    monitoring,
    reconciliation,
    uncertainty,
    users,
    workflow,
)

api_router = APIRouter()

# Sign-in is public; every other route needs a signed-in user. The users routes are
# for administrators only (require_admin, which answers 404 to everyone else).
signed_in = [Depends(get_current_user)]

api_router.include_router(auth.router, prefix="/auth", tags=["Authentication"])

api_router.include_router(datasets.router, prefix="/datasets", tags=["Datasets & Data Quality"], dependencies=signed_in)
api_router.include_router(hierarchy.router, prefix="/hierarchy", tags=["Hierarchy & Summing Matrix"], dependencies=signed_in)
api_router.include_router(forecasts.router, prefix="/forecasts", tags=["Forecasting Studio"], dependencies=signed_in)
api_router.include_router(reconciliation.router, prefix="/reconciliation", tags=["Forecast Reconciliation"], dependencies=signed_in)
api_router.include_router(uncertainty.router, prefix="/calibration", tags=["Uncertainty & Calibration"], dependencies=signed_in)
api_router.include_router(inventory.router, prefix="/inventory", tags=["Inventory Decision Simulator"], dependencies=signed_in)
api_router.include_router(evaluations.router, prefix="/evaluations", tags=["Model Evaluation & Benchmarks"], dependencies=signed_in)
api_router.include_router(monitoring.router, prefix="/monitoring", tags=["Monitoring, Drift & Audit"], dependencies=signed_in)
api_router.include_router(workflow.router, prefix="/workflow", tags=["Planning Workflow"], dependencies=signed_in)
api_router.include_router(users.router, prefix="/users", tags=["Users (admin only)"])
api_router.include_router(admin.router, prefix="/admin", tags=["Admin panel (admin only)"])


@api_router.get("/health", tags=["System"])
def api_health():
    """Lightweight liveness check used by the frontend status indicator."""
    return {"status": "healthy", "version": settings.app_version}

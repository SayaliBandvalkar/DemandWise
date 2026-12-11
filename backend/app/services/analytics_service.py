"""Analytics, evaluation benchmark, drift monitoring, and audit log service."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Dict, List, Optional
import numpy as np
import pandas as pd

from backend.app.core.config import settings
from backend.app.schemas.monitoring import (
    AuditChainIssue,
    AuditLogRecordResponse,
    AuditVerificationResponse,
    DriftResponse,
)
from backend.app.services.data_service import DataService, audit_logger
from backend.app.services.forecast_service import ForecastService
from demandwise.monitoring.drift import calculate_psi, calculate_tracking_signal


class AnalyticsService:
    """Manages benchmarks, drift detection, and compliance audit trail retrieval."""

    @classmethod
    def get_benchmark_results(cls) -> Dict[str, Any]:
        """Fetch pre-computed benchmark results or fallback to basic structure."""
        json_path = settings.artifacts_dir / "experiments" / "benchmark_results.json"
        if json_path.exists():
            with open(json_path, "r") as f:
                return json.load(f)
        return {
            "models_benchmark": [],
            "reconciliation_benchmark": [],
            "calibration_summary": [],
            "inventory_benchmark": [],
            "ablation_stress_test": [],
        }

    @classmethod
    def evaluate_drift(cls, series_name: str = "Total") -> DriftResponse:
        """Compute PSI and Tracking Signal between train baseline and test periods."""
        tree, wide_df = DataService.get_hierarchy_tree()

        if series_name not in wide_df.columns:
            series_name = "Total"

        full_series = wide_df[series_name]
        n_total = len(full_series)

        baseline = full_series.iloc[: n_total - 28].values
        target = full_series.iloc[n_total - 28 :].values

        psi_val = calculate_psi(baseline, target)
        if psi_val < 0.10:
            level = "STABLE"
            summary = "No significant distributional shift detected between baseline and target periods."
        elif psi_val < 0.25:
            level = "MODERATE"
            summary = "Moderate distributional shift detected. Model performance should be closely watched."
        else:
            level = "SIGNIFICANT"
            summary = "Significant distributional shift detected. Retraining is strongly recommended."

        # Tracking signal: fit a real forecaster on the baseline window and
        # measure cumulative bias of its predictions over the target window.
        ts_model_name = "lightgbm"
        try:
            model = ForecastService.get_model_instance(ts_model_name)
            model.fit(full_series.iloc[: n_total - 28])
            forecasts = np.asarray(model.predict(len(target)), dtype=float)
        except Exception:
            ts_model_name = "seasonal_naive"
            model = ForecastService.get_model_instance(ts_model_name)
            model.fit(full_series.iloc[: n_total - 28])
            forecasts = np.asarray(model.predict(len(target)), dtype=float)
        _, max_ts = calculate_tracking_signal(target, forecasts)

        return DriftResponse(
            series_name=series_name,
            psi_value=round(psi_val, 4),
            psi_alert_level=level,
            max_tracking_signal=round(max_ts, 2),
            tracking_signal_alert=max_ts > 4.0,
            summary=summary,
            tracking_signal_model=getattr(model, "name", ts_model_name),
            tracking_signal_window_days=len(target),
        )

    @classmethod
    def get_audit_logs(cls, limit: int = 50) -> List[AuditLogRecordResponse]:
        """Retrieve recent SQLite audit log entries."""
        df = audit_logger.get_recent_logs(limit=limit)
        records: List[AuditLogRecordResponse] = []
        for _, row in df.iterrows():
            details_obj = {}
            try:
                details_obj = json.loads(row["details_json"])
            except Exception:
                details_obj = {"raw": str(row["details_json"])}

            records.append(
                AuditLogRecordResponse(
                    id=int(row["id"]),
                    timestamp=str(row["timestamp"]),
                    event_type=str(row["event_type"]),
                    action=str(row["action"]),
                    status=str(row["status"]),
                    actor=str(row["actor"]),
                    details=details_obj,
                    record_hash=str(row["record_hash"]),
                    prev_hash=None if pd.isna(row["prev_hash"]) else str(row["prev_hash"]),
                    hash_version=int(row["hash_version"]),
                )
            )
        return records

    @classmethod
    def verify_audit_chain(cls) -> AuditVerificationResponse:
        """Re-verify every audit record hash and chain link."""
        from datetime import datetime, timezone

        result = audit_logger.verify_chain()
        return AuditVerificationResponse(
            valid=result.valid,
            total_records=result.total_records,
            chained_records=result.chained_records,
            legacy_records=result.legacy_records,
            head_hash=result.head_hash,
            verified_at=datetime.now(timezone.utc).isoformat(),
            issues=[AuditChainIssue(record_id=i.record_id, problem=i.problem) for i in result.issues],
            issues_truncated=result.issues_truncated,
        )

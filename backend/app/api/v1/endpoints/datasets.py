"""Dataset management and data quality API endpoints."""

from __future__ import annotations

from typing import Any, Dict, List
import pandas as pd
from fastapi import APIRouter, File, HTTPException, UploadFile

from backend.app.schemas.dataset import (
    DataQualityResponse,
    DatasetSummaryResponse,
    GenerateDemoRequest,
    MonthlyTrendPoint,
)
from backend.app.core.limits import max_upload_bytes
from backend.app.services.data_service import DataService

router = APIRouter()


@router.get("", response_model=DatasetSummaryResponse)
def get_current_dataset_summary():
    """Get metadata and statistical summary of the active dataset."""
    df = DataService.load_dataset()
    tree, _ = DataService.get_hierarchy_tree()

    zero_count = int((df["units_sold"] == 0).sum())
    total_rev = float((df["units_sold"] * df["unit_price"]).sum())
    total_units = float(df["units_sold"].sum())
    total_cost = float((df["units_sold"] * df["unit_cost"]).sum())

    return DatasetSummaryResponse(
        name="retail_hierarchical_dataset",
        file_path=str(DataService.get_dataset_path()),
        total_records=len(df),
        num_skus=int(df["sku_id"].nunique()),
        num_stores=int(df["store_id"].nunique()),
        num_categories=int(df["category"].nunique()),
        num_regions=int(df["region"].nunique()),
        date_min=df["date"].min().strftime("%Y-%m-%d"),
        date_max=df["date"].max().strftime("%Y-%m-%d"),
        zero_demand_percentage=round((zero_count / max(1, len(df))) * 100.0, 2),
        total_revenue=round(total_rev, 2),
        total_units=round(total_units, 1),
        source_name=DataService.source_name,
        total_cost=round(total_cost, 2),
        gross_margin_pct=round((total_rev - total_cost) / total_rev * 100.0, 2) if total_rev else 0.0,
    )


@router.get("/trend", response_model=List[MonthlyTrendPoint])
def get_monthly_trend():
    """Monthly total units sold and revenue across the whole hierarchy."""
    df = DataService.load_dataset()
    tmp = df.assign(
        month=df["date"].dt.to_period("M").astype(str),
        revenue=df["units_sold"] * df["unit_price"],
    )
    grouped = tmp.groupby("month").agg(
        units=("units_sold", "sum"),
        revenue=("revenue", "sum"),
        days=("date", "nunique"),
    )
    return [
        MonthlyTrendPoint(month=m, units=round(float(r.units), 1), revenue=round(float(r.revenue), 2), days=int(r.days))
        for m, r in grouped.iterrows()
    ]


@router.get("/quality", response_model=DataQualityResponse)
def get_dataset_quality():
    """Execute validation suite and return detailed data quality diagnostics."""
    diagnostics = DataService.validate_current_dataset()
    return DataQualityResponse(**diagnostics)


@router.post("/generate-demo", response_model=DatasetSummaryResponse)
def generate_demo_dataset(req: GenerateDemoRequest):
    """Regenerate deterministic retail hierarchy dataset with specified dimensions."""
    df = DataService.generate_demo_dataset(
        num_skus=req.num_skus,
        num_stores=req.num_stores,
        num_regions=req.num_regions,
        random_seed=req.random_seed,
    )
    return get_current_dataset_summary()


@router.post("/upload")
async def upload_dataset_csv(file: UploadFile = File(...)):
    """Upload CSV dataset, validate schema, and activate if valid."""
    if not (file.filename or "").lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only CSV files are accepted.")

    # Read in pieces and stop at the size limit, so a huge file cannot fill the server's memory.
    limit = max_upload_bytes()
    chunks, size = [], 0
    while True:
        chunk = await file.read(1024 * 1024)
        if not chunk:
            break
        size += len(chunk)
        if size > limit:
            raise HTTPException(
                status_code=413,
                detail=f"The file is too large. The limit is {limit / (1024 * 1024):g} MB.",
            )
        chunks.append(chunk)
    content = b"".join(chunks)
    result = DataService.upload_dataset(content, file.filename)
    if not result["success"]:
        raise HTTPException(status_code=422, detail=result)
    return {"message": "Dataset uploaded and activated successfully.", "details": result}

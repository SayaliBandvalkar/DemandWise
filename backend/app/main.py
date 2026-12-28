"""DemandWise FastAPI Backend Application.

Project MDS-07: Hierarchical Demand Forecasting with Probabilistic Reconciliation
and Inventory Decisions.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path
from typing import Optional

# Ensure workspace root and src are accessible in sys.path
BASE_DIR = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(BASE_DIR))
sys.path.insert(0, str(BASE_DIR / "src"))

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles

from backend.app.api.v1.router import api_router
from backend.app.core.config import settings
from backend.app.services.data_service import DataService

from contextlib import asynccontextmanager


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Verify dataset and hierarchy initialization on service start."""
    try:
        DataService.load_dataset()
    except Exception as e:
        print(f"Warning on startup data initialization: {e}")
    yield


# The interactive API pages (/docs, /redoc) are on in development and off in
# production (DEBUG=false) unless ENABLE_API_DOCS=true.
API_DOCS = settings.debug or os.getenv("ENABLE_API_DOCS", "false").lower() in ("true", "1")

app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="Enterprise REST API for Hierarchical Demand Forecasting, Reconciliation & Inventory Intelligence (MDS-07)",
    docs_url="/docs" if API_DOCS else None,
    redoc_url="/redoc" if API_DOCS else None,
    openapi_url="/openapi.json" if API_DOCS else None,
    lifespan=lifespan,
)

# CORS middleware for React Vite / Dev Server
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount versioned API routes
app.include_router(api_router, prefix=settings.api_v1_prefix)


@app.get("/health")
def health_check():
    """Service health and diagnostic status."""
    return {
        "status": "healthy",
        "service": settings.app_name,
        "version": settings.app_version,
        "environment": "production" if not settings.debug else "development",
    }


def static_file(root: Path, requested: str) -> Optional[Path]:
    """The file under ``root`` that ``requested`` names, or None.

    Anything that would leave ``root`` (``..``, encoded slashes or backslashes,
    absolute paths) gives None, so only the built website can be downloaded.
    """
    if not requested or "\\" in requested or "\x00" in requested:
        return None
    root = root.resolve()
    try:
        candidate = (root / requested).resolve()
    except (OSError, ValueError):
        return None
    if candidate == root or root not in candidate.parents or not candidate.is_file():
        return None
    return candidate


# Paths the website never serves: unknown API addresses get a real 404 instead of the page.
_NOT_PAGES = ("api/", "docs", "redoc", "openapi.json")

# Optional production frontend SPA serving (when SERVE_FRONTEND=true)
dist_dir = BASE_DIR / "frontend" / "dist"
if settings.serve_frontend and dist_dir.exists() and (dist_dir / "index.html").exists():
    assets_dir = dist_dir / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    async def serve_spa(full_path: str):
        if full_path == "api" or full_path.startswith(_NOT_PAGES):
            raise HTTPException(status_code=404, detail="Not found.")
        found = static_file(dist_dir, full_path)
        if found is not None:
            return FileResponse(str(found))
        if "." in full_path.rsplit("/", 1)[-1]:
            # A missing file such as /logo.png or /../secret: not found, not the page.
            raise HTTPException(status_code=404, detail="Not found.")
        return FileResponse(str(dist_dir / "index.html"))
else:
    @app.get("/", include_in_schema=False)
    def root():
        """Send the root path to the API documentation, or the health check when docs are off."""
        return RedirectResponse(url="/docs" if API_DOCS else "/health")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.app.main:app", host="127.0.0.1", port=8000, reload=True)

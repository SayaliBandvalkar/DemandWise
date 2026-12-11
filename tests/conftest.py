"""Shared pytest configuration.

The backend creates its audit logger when ``backend.app.services.data_service``
is first imported, using ``settings.db_path``. Point that at a throwaway
database *before* any test module imports the app, so test runs never write to
the committed ``artifacts/demandwise_audit.db``.
"""

from __future__ import annotations

import os
import shutil
import tempfile
from pathlib import Path

_AUDIT_TMP_DIR = Path(tempfile.mkdtemp(prefix="demandwise_test_audit_"))
os.environ["DEMANDWISE_AUDIT_DB"] = str(_AUDIT_TMP_DIR / "audit.db")


def pytest_unconfigure(config):
    shutil.rmtree(_AUDIT_TMP_DIR, ignore_errors=True)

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
# Fixed signing key so tests never create artifacts/.demandwise_secret.
os.environ.setdefault("DEMANDWISE_SECRET_KEY", "test-only-secret-key")
# Throwaway account database with a known first administrator.
os.environ["DEMANDWISE_USERS_DB"] = str(_AUDIT_TMP_DIR / "users.db")
os.environ["DEMANDWISE_ADMIN_USERNAME"] = "sayali"
os.environ["DEMANDWISE_ADMIN_PASSWORD"] = "test-admin-password"
# The test client always has the same address, so lift the per-address limits;
# the limit tests use their own small limiters.
os.environ["DEMANDWISE_SIGNUPS_PER_HOUR"] = "1000"
os.environ["DEMANDWISE_SIGNIN_FAILURES_PER_ADDRESS"] = "1000"


def pytest_unconfigure(config):
    shutil.rmtree(_AUDIT_TMP_DIR, ignore_errors=True)

"""Sign-in, the admin-only user panel, audit attribution and the planning workflow."""

import base64
import json

import pytest
from fastapi.testclient import TestClient

from backend.app.main import app

ADMIN = ("sayali", "test-admin-password")


def _client(username: str | None = None, password: str | None = None) -> TestClient:
    c = TestClient(app)
    if username:
        resp = c.post("/api/v1/auth/login", json={"username": username, "password": password})
        assert resp.status_code == 200, resp.text
        c.headers.update({"Authorization": f"Bearer {resp.json()['access_token']}"})
    return c


@pytest.fixture(scope="module")
def admin():
    return _client(*ADMIN)


@pytest.fixture(scope="module")
def member(admin):
    """An ordinary user the admin adds through the users panel."""
    resp = admin.post("/api/v1/users", json={"username": "riya", "name": "Riya", "password": "riya-password", "role": "user"})
    assert resp.status_code in (201, 400), resp.text  # 400 if a previous test module already added her
    return _client("riya", "riya-password")


# ---------------------------------------------------------------- sign-in


def test_health_stays_public():
    assert _client().get("/api/v1/health").status_code == 200


def test_api_requires_sign_in():
    resp = _client().get("/api/v1/datasets")
    assert resp.status_code == 401
    assert resp.headers.get("www-authenticate") == "Bearer"


def test_no_demo_accounts_are_offered():
    assert _client().get("/api/v1/auth/demo-accounts").status_code == 404
    for username, password in [("admin", "admin-demo"), ("planner", "planner-demo"), ("manager", "manager-demo")]:
        assert _client().post("/api/v1/auth/login", json={"username": username, "password": password}).status_code == 401


def test_first_admin_signs_in_with_any_username_case():
    resp = _client().post("/api/v1/auth/login", json={"username": "Sayali", "password": ADMIN[1]})
    assert resp.status_code == 200
    assert resp.json()["user"]["role"] == "admin"


@pytest.mark.parametrize("token", ["garbage", "a.b", "e30.AAAA"])
def test_invalid_tokens_are_rejected(token):
    resp = _client().get("/api/v1/datasets", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 401


def test_tampered_token_is_rejected(member):
    token = member.headers["Authorization"].split(" ", 1)[1]
    payload, sig = token.split(".")
    claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
    claims["sub"] = "sayali"  # try to become the admin without re-signing
    forged = base64.urlsafe_b64encode(json.dumps(claims).encode()).rstrip(b"=").decode()
    resp = _client().get("/api/v1/users", headers={"Authorization": f"Bearer {forged}.{sig}"})
    assert resp.status_code == 401


def test_wrong_password_fails_and_is_audited(admin):
    resp = _client().post("/api/v1/auth/login", json={"username": "sayali", "password": "nope"})
    assert resp.status_code == 401
    logs = admin.get("/api/v1/monitoring/audit?limit=5").json()
    assert any(r["event_type"] == "AUTH" and r["status"] == "WARNING" for r in logs)


def test_me_reports_permissions(admin, member):
    assert "users:manage" in admin.get("/api/v1/auth/me").json()["permissions"]
    me = member.get("/api/v1/auth/me").json()
    assert me["role"] == "user"
    assert me["permissions"] == []


# ---------------------------------------------------------------- admin panel


def test_users_panel_is_invisible_to_ordinary_users(member):
    assert member.get("/api/v1/users").status_code == 404
    assert member.post("/api/v1/users", json={"username": "x" * 5, "password": "y" * 10}).status_code == 404
    assert member.delete("/api/v1/users/sayali").status_code == 404


def test_users_panel_never_returns_passwords(admin, member):
    users = admin.get("/api/v1/users").json()
    assert {"sayali", "riya"} <= {u["username"] for u in users}
    assert all("password" not in key and "salt" not in key for u in users for key in u)


def test_create_validates_input(admin):
    assert admin.post("/api/v1/users", json={"username": "riya", "password": "another-pass"}).status_code == 400
    assert admin.post("/api/v1/users", json={"username": "bad name!", "password": "long-enough"}).status_code == 400
    assert admin.post("/api/v1/users", json={"username": "shorty", "password": "short"}).status_code == 422


def test_admin_can_edit_and_delete_a_user(admin):
    assert admin.post("/api/v1/users", json={"username": "temp.user", "name": "Temp", "password": "first-pass"}).status_code == 201
    old_session = _client("temp.user", "first-pass")

    resp = admin.patch("/api/v1/users/temp.user", json={"name": "Temp Renamed", "password": "second-pass"})
    assert resp.status_code == 200
    assert resp.json()["name"] == "Temp Renamed"
    # A new password ends existing sessions and the old password stops working.
    assert old_session.get("/api/v1/datasets").status_code == 401
    assert _client().post("/api/v1/auth/login", json={"username": "temp.user", "password": "first-pass"}).status_code == 401
    new_session = _client("temp.user", "second-pass")

    assert admin.delete("/api/v1/users/temp.user").status_code == 204
    assert new_session.get("/api/v1/datasets").status_code == 401
    assert admin.delete("/api/v1/users/temp.user").status_code == 404


def test_admin_cannot_lock_themselves_out(admin):
    assert admin.delete("/api/v1/users/sayali").status_code == 400
    assert admin.patch("/api/v1/users/sayali", json={"role": "user"}).status_code == 400
    assert admin.get("/api/v1/auth/me").json()["role"] == "admin"


def test_account_changes_are_audited_for_admins_only(admin, member):
    admin_events = {r["event_type"] for r in admin.get("/api/v1/monitoring/audit?limit=50").json()}
    member_events = {r["event_type"] for r in member.get("/api/v1/monitoring/audit?limit=50").json()}
    assert "USER_ADMIN" in admin_events
    assert "USER_ADMIN" not in member_events


# ---------------------------------------------------------------- planning


def test_ordinary_users_can_run_every_planning_step(member):
    resp = member.post("/api/v1/forecasts", json={"series_name": "Total", "model_name": "naive", "horizon": 7})
    assert resp.status_code == 200


def test_actions_are_attributed_to_the_signed_in_user(member, admin):
    resp = member.post("/api/v1/forecasts", json={"series_name": "Total", "model_name": "naive", "horizon": 7})
    assert resp.status_code == 200
    latest = admin.get("/api/v1/monitoring/audit?limit=1").json()[0]
    assert latest["event_type"] == "FORECAST_RUN"
    assert latest["actor"] == "riya (User)"


def test_decision_is_recorded_and_completes_the_workflow(member):
    payload = {
        "sku_id": "SKU0001",
        "store_id": "ST001",
        "policy": "Uncertainty Aware",
        "target_service_level": 0.95,
        "total_cost": 100.0,
        "fill_rate_pct": 97.5,
        "note": "Approved for next cycle",
    }
    resp = member.post("/api/v1/workflow/decisions", json=payload)
    assert resp.status_code == 200
    assert resp.json()["actor"].startswith("riya")

    status = member.get("/api/v1/workflow/status").json()
    steps = {s["key"]: s for s in status["steps"]}
    assert steps["decision"]["done"] is True
    assert steps["decision"]["last_by"].startswith("riya")
    assert [s["key"] for s in status["steps"]] == ["data", "forecast", "reconcile", "uncertainty", "inventory", "decision"]


def test_decision_rejects_unknown_policy(member):
    resp = member.post(
        "/api/v1/workflow/decisions",
        json={"sku_id": "S", "store_id": "T", "policy": "Whatever", "target_service_level": 0.9, "total_cost": 1, "fill_rate_pct": 50},
    )
    assert resp.status_code == 422

"""Sign-in, sign-up, audit attribution and the planning workflow."""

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
def member():
    """An ordinary user who creates their own account."""
    resp = _client().post("/api/v1/auth/register", json={"username": "riya", "name": "Riya", "password": "riya-password"})
    assert resp.status_code in (201, 400), resp.text  # 400 if a previous test module already made it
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
    resp = _client().get("/api/v1/auth/me", headers={"Authorization": f"Bearer {forged}.{sig}"})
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


def test_anyone_can_create_an_account_and_sign_in():
    resp = _client().post("/api/v1/auth/register", json={"username": "Akk", "name": "Akk", "password": "akk-password"})
    assert resp.status_code == 201, resp.text
    body = resp.json()
    assert body["user"]["username"] == "akk"
    assert body["user"]["role"] == "user"  # sign-up never grants admin

    # The returned token works, and the account can sign in again later.
    me = _client().get("/api/v1/auth/me", headers={"Authorization": f"Bearer {body['access_token']}"})
    assert me.status_code == 200
    _client("akk", "akk-password")


def test_sign_up_rejects_taken_names_and_short_passwords():
    assert _client().post("/api/v1/auth/register", json={"username": "sayali", "password": "whatever-123"}).status_code == 400
    assert _client().post("/api/v1/auth/register", json={"username": "newbie", "password": "short"}).status_code == 422
    assert _client().post("/api/v1/auth/register", json={"username": "bad name!", "password": "long-enough"}).status_code == 400
    # Extra fields such as a role are ignored: still an ordinary user.
    resp = _client().post("/api/v1/auth/register", json={"username": "sneaky", "password": "long-enough", "role": "admin"})
    assert resp.status_code == 201
    assert resp.json()["user"]["role"] == "user"


# ---------------------------------------------------------------- no admin panel


@pytest.mark.parametrize(
    "method, path",
    [
        ("get", "/api/v1/users"),
        ("post", "/api/v1/users"),
        ("delete", "/api/v1/users/riya"),
        ("get", "/api/v1/admin/overview"),
        ("patch", "/api/v1/admin/settings"),
        ("get", "/api/v1/auth/site"),
    ],
)
def test_admin_panel_is_gone_even_for_the_administrator(admin, method, path):
    assert getattr(admin, method)(path).status_code in (404, 405)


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

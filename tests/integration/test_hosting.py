"""Protections for a hosted copy: sign-in limits, the sign-up switch, upload size and safe file serving."""

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app.api.v1.endpoints import auth
from backend.app.core.limits import RateLimiter
from backend.app.main import app, static_file

ADMIN = ("sayali", "test-admin-password")


def _signed_in() -> TestClient:
    c = TestClient(app)
    resp = c.post("/api/v1/auth/login", json={"username": ADMIN[0], "password": ADMIN[1]})
    assert resp.status_code == 200, resp.text
    c.headers.update({"Authorization": f"Bearer {resp.json()['access_token']}"})
    return c


# ---------------------------------------------------------------- sign-in limits


def test_repeated_wrong_passwords_are_paused(monkeypatch):
    monkeypatch.setattr(auth, "failed_sign_ins_per_account", RateLimiter(limit=3, window_seconds=600))
    c = TestClient(app)
    resp = c.post("/api/v1/auth/register", json={"username": "guessme", "password": "right-password"})
    assert resp.status_code == 201, resp.text
    for _ in range(3):
        assert c.post("/api/v1/auth/login", json={"username": "guessme", "password": "wrong-one"}).status_code == 401
    # Now even the right password waits, and the answer says for how long.
    resp = c.post("/api/v1/auth/login", json={"username": "GuessMe", "password": "right-password"})
    assert resp.status_code == 429
    assert "try again in" in resp.json()["detail"]
    assert int(resp.headers["retry-after"]) > 0


def test_a_good_sign_in_clears_earlier_mistakes(monkeypatch):
    monkeypatch.setattr(auth, "failed_sign_ins_per_account", RateLimiter(limit=3, window_seconds=600))
    c = TestClient(app)
    assert c.post("/api/v1/auth/register", json={"username": "typo.user", "password": "right-password"}).status_code == 201
    for _ in range(2):
        c.post("/api/v1/auth/login", json={"username": "typo.user", "password": "wrong-one"})
    assert c.post("/api/v1/auth/login", json={"username": "typo.user", "password": "right-password"}).status_code == 200
    for _ in range(2):
        c.post("/api/v1/auth/login", json={"username": "typo.user", "password": "wrong-one"})
    assert c.post("/api/v1/auth/login", json={"username": "typo.user", "password": "right-password"}).status_code == 200


def test_sign_ups_are_limited_per_address(monkeypatch):
    monkeypatch.setattr(auth, "sign_ups_per_address", RateLimiter(limit=2, window_seconds=600))
    c = TestClient(app)
    assert c.post("/api/v1/auth/register", json={"username": "many.one", "password": "long-enough"}).status_code == 201
    assert c.post("/api/v1/auth/register", json={"username": "many.two", "password": "long-enough"}).status_code == 201
    assert c.post("/api/v1/auth/register", json={"username": "many.three", "password": "long-enough"}).status_code == 429


def test_limiter_forgets_old_events():
    limiter = RateLimiter(limit=1, window_seconds=0)
    limiter.hit("k")
    assert limiter.retry_after("k") == 0


# ---------------------------------------------------------------- sign-up switch


def test_sign_up_is_on_by_default():
    assert TestClient(app).get("/api/v1/auth/options").json() == {"sign_up": True}


def test_sign_up_can_be_turned_off(monkeypatch):
    monkeypatch.setenv("DEMANDWISE_ALLOW_SIGNUP", "false")
    c = TestClient(app)
    assert c.get("/api/v1/auth/options").json() == {"sign_up": False}
    resp = c.post("/api/v1/auth/register", json={"username": "blocked", "password": "long-enough"})
    assert resp.status_code == 403
    # Existing accounts still sign in.
    assert c.post("/api/v1/auth/login", json={"username": ADMIN[0], "password": ADMIN[1]}).status_code == 200


# ---------------------------------------------------------------- uploads


def test_uploads_over_the_size_limit_are_refused(monkeypatch):
    monkeypatch.setenv("DEMANDWISE_MAX_UPLOAD_MB", "0.001")  # about 1 KB
    big = b"date,store_id,sku_id,units\n" + b"2024-01-01,ST001,SKU0001,5\n" * 200
    resp = _signed_in().post("/api/v1/datasets/upload", files={"file": ("big.csv", big, "text/csv")})
    assert resp.status_code == 413
    assert "too large" in resp.json()["detail"]


def test_only_csv_uploads_are_accepted():
    resp = _signed_in().post("/api/v1/datasets/upload", files={"file": ("data.xlsx", b"x", "application/octet-stream")})
    assert resp.status_code == 400


# ---------------------------------------------------------------- serving the website


@pytest.fixture
def site(tmp_path: Path) -> Path:
    root = tmp_path / "dist"
    (root / "assets").mkdir(parents=True)
    (root / "index.html").write_text("page")
    (root / "assets" / "app.js").write_text("js")
    (tmp_path / "secret.txt").write_text("secret")
    return root


def test_website_files_are_served(site):
    assert static_file(site, "index.html") == (site / "index.html").resolve()
    assert static_file(site, "assets/app.js") == (site / "assets" / "app.js").resolve()


@pytest.mark.parametrize(
    "requested",
    ["../secret.txt", "assets/../../secret.txt", "..\\secret.txt", "/etc/passwd", "C:/Windows/win.ini", "", "assets", "missing.js", "a\x00b"],
)
def test_nothing_outside_the_website_can_be_downloaded(site, requested):
    assert static_file(site, requested) is None

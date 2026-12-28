"""Authentication, the user store and admin-only access for the DemandWise API.

Design (standard library only, no extra dependencies):

* Accounts live in a small SQLite database (``artifacts/demandwise_users.db`` by
  default, git-ignored; override with ``DEMANDWISE_USERS_DB``). Passwords are
  kept only as salted PBKDF2-SHA256 hashes.
* There are two roles. ``admin`` can do everything and is the only role that can
  see and manage accounts. ``user`` can use every planning page.
* When the database has no accounts yet, the first administrator is created:
  username ``DEMANDWISE_ADMIN_USERNAME`` (default ``demandwise``) with the password in
  ``DEMANDWISE_ADMIN_PASSWORD``. If that is not set a random password is
  generated once, written to ``artifacts/.demandwise_admin_password``
  (git-ignored) and printed in the server log, so it can be changed after
  signing in.
* Sign-in returns a bearer token: ``base64url(payload).base64url(HMAC-SHA256)``
  with an expiry. The token carries the account's ``token_version``, which goes
  up whenever the password or role changes, so old sessions stop working. A
  deleted account's tokens stop working at once.
* Each request's user is stored in a context variable so the audit log can
  record *who* performed an action.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import logging
import os
import re
import secrets
import sqlite3
import threading
import time
from contextvars import ContextVar
from dataclasses import dataclass
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path
from typing import Dict, List, Optional

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from backend.app.core.config import settings

logger = logging.getLogger(__name__)

TOKEN_TTL_SECONDS = 8 * 60 * 60  # one working day
PBKDF2_ITERATIONS = 200_000
MIN_PASSWORD_LENGTH = 8
USERNAME_PATTERN = re.compile(r"^[a-z0-9][a-z0-9._-]{2,31}$")

ROLE_LABELS: Dict[str, str] = {
    "admin": "Administrator",
    "user": "User",
}

# Things only some roles may do. Every other page and action is open to any signed-in user.
PERMISSIONS: Dict[str, frozenset] = {
    "users:manage": frozenset({"admin"}),
}


@dataclass(frozen=True)
class User:
    username: str
    name: str
    role: str
    token_version: int = 0

    @property
    def role_label(self) -> str:
        return ROLE_LABELS.get(self.role, self.role)

    def can(self, permission: str) -> bool:
        return self.role in PERMISSIONS.get(permission, frozenset())

    def to_dict(self) -> Dict[str, object]:
        return {
            "username": self.username,
            "name": self.name,
            "role": self.role,
            "role_label": self.role_label,
            "permissions": sorted(p for p in PERMISSIONS if self.can(p)),
        }


# Site-wide switches and their defaults.
SITE_DEFAULTS: Dict[str, object] = {
    "allow_signup": True,  # anyone may create an account on the sign-in page
    "maintenance": False,  # only administrators may sign in and use the API
    "announcement": "",  # a message shown to everyone at the top of every page
}
MAINTENANCE_MESSAGE = "DemandWise is down for maintenance. Please try again later."

current_user: ContextVar[Optional[User]] = ContextVar("demandwise_current_user", default=None)


class UserError(ValueError):
    """A user-management request that breaks a rule (shown to the admin as-is)."""


# ---------------------------------------------------------------- passwords


def _hash_password(password: str, salt: bytes) -> bytes:
    return hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS)


def _check_password_rules(password: str) -> None:
    if len(password or "") < MIN_PASSWORD_LENGTH:
        raise UserError(f"The password must be at least {MIN_PASSWORD_LENGTH} characters.")


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


# ---------------------------------------------------------------- user store


class UserStore:
    """Accounts in SQLite. One connection per call, so it is safe across threads."""

    def __init__(self, db_path: Path):
        self.db_path = Path(db_path)
        self._lock = threading.Lock()
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        with self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS users (
                    username      TEXT PRIMARY KEY,
                    name          TEXT NOT NULL,
                    role          TEXT NOT NULL,
                    salt          BLOB NOT NULL,
                    password_hash BLOB NOT NULL,
                    token_version INTEGER NOT NULL DEFAULT 0,
                    created_at    TEXT NOT NULL,
                    updated_at    TEXT NOT NULL,
                    last_login_at TEXT
                )
                """
            )
            # Site-wide switches the administrator controls (key -> JSON value).
            conn.execute("CREATE TABLE IF NOT EXISTS site_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)")

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, timeout=30)
        conn.row_factory = sqlite3.Row
        return conn

    @staticmethod
    def _user(row: sqlite3.Row) -> User:
        return User(username=row["username"], name=row["name"], role=row["role"], token_version=row["token_version"])

    @staticmethod
    def _public(row: sqlite3.Row) -> Dict[str, object]:
        return {
            "username": row["username"],
            "name": row["name"],
            "role": row["role"],
            "role_label": ROLE_LABELS.get(row["role"], row["role"]),
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
            "last_login_at": row["last_login_at"],
        }

    # -- reads

    def count(self) -> int:
        with self._connect() as conn:
            return int(conn.execute("SELECT COUNT(*) FROM users").fetchone()[0])

    def _row(self, conn: sqlite3.Connection, username: str) -> Optional[sqlite3.Row]:
        return conn.execute("SELECT * FROM users WHERE username = ?", ((username or "").strip().lower(),)).fetchone()

    def get(self, username: str) -> Optional[User]:
        with self._connect() as conn:
            row = self._row(conn, username)
        return self._user(row) if row else None

    def list(self) -> List[Dict[str, object]]:
        with self._connect() as conn:
            rows = conn.execute("SELECT * FROM users ORDER BY role = 'admin' DESC, username").fetchall()
        return [self._public(r) for r in rows]

    def public(self, username: str) -> Dict[str, object]:
        with self._connect() as conn:
            row = self._row(conn, username)
        if row is None:
            raise KeyError(username)
        return self._public(row)

    # -- sign-in

    def authenticate(self, username: str, password: str) -> Optional[User]:
        with self._connect() as conn:
            row = self._row(conn, username)
            if row is None:
                # Spend the same time as a real check so usernames cannot be probed by timing.
                _hash_password(password or "", b"0" * 16)
                return None
            if not hmac.compare_digest(_hash_password(password or "", row["salt"]), row["password_hash"]):
                return None
            conn.execute("UPDATE users SET last_login_at = ? WHERE username = ?", (_now(), row["username"]))
        return self._user(row)

    # -- changes (admin only; the API layer checks the caller)

    def create(self, username: str, name: str, password: str, role: str) -> User:
        username = (username or "").strip().lower()
        name = (name or "").strip() or username
        if not USERNAME_PATTERN.match(username):
            raise UserError("Usernames are 3–32 characters: lowercase letters, digits, dot, dash or underscore.")
        if role not in ROLE_LABELS:
            raise UserError("Choose a role: Administrator or User.")
        _check_password_rules(password)
        salt = secrets.token_bytes(16)
        with self._lock, self._connect() as conn:
            if self._row(conn, username) is not None:
                raise UserError(f"The username '{username}' is already taken.")
            now = _now()
            conn.execute(
                "INSERT INTO users (username, name, role, salt, password_hash, token_version, created_at, updated_at)"
                " VALUES (?, ?, ?, ?, ?, 0, ?, ?)",
                (username, name, role, salt, _hash_password(password, salt), now, now),
            )
        return User(username=username, name=name, role=role)

    def _admins(self, conn: sqlite3.Connection) -> int:
        return int(conn.execute("SELECT COUNT(*) FROM users WHERE role = 'admin'").fetchone()[0])

    def update(
        self,
        username: str,
        *,
        new_username: Optional[str] = None,
        name: Optional[str] = None,
        role: Optional[str] = None,
        password: Optional[str] = None,
    ) -> User:
        with self._lock, self._connect() as conn:
            row = self._row(conn, username)
            if row is None:
                raise KeyError(username)
            target = row["username"]
            if new_username is not None and new_username.strip().lower() != row["username"]:
                target = new_username.strip().lower()
                if not USERNAME_PATTERN.match(target):
                    raise UserError("Usernames are 3–32 characters: lowercase letters, digits, dot, dash or underscore.")
                if self._row(conn, target) is not None:
                    raise UserError(f"The username '{target}' is already taken.")
            new_name = (name.strip() if name is not None else row["name"]) or row["username"]
            new_role = role if role is not None else row["role"]
            if new_role not in ROLE_LABELS:
                raise UserError("Choose a role: Administrator or User.")
            if row["role"] == "admin" and new_role != "admin" and self._admins(conn) <= 1:
                raise UserError("There must always be at least one administrator.")
            salt, pw_hash = row["salt"], row["password_hash"]
            if password:
                _check_password_rules(password)
                salt = secrets.token_bytes(16)
                pw_hash = _hash_password(password, salt)
            # A new username, password or role ends the account's existing sessions.
            changed_login = bool(password) or new_role != row["role"] or target != row["username"]
            version = row["token_version"] + (1 if changed_login else 0)
            conn.execute(
                "UPDATE users SET username = ?, name = ?, role = ?, salt = ?, password_hash = ?, token_version = ?,"
                " updated_at = ? WHERE username = ?",
                (target, new_name, new_role, salt, pw_hash, version, _now(), row["username"]),
            )
        return User(username=target, name=new_name, role=new_role, token_version=version)

    def delete(self, username: str) -> None:
        with self._lock, self._connect() as conn:
            row = self._row(conn, username)
            if row is None:
                raise KeyError(username)
            if row["role"] == "admin" and self._admins(conn) <= 1:
                raise UserError("You cannot delete the only administrator.")
            conn.execute("DELETE FROM users WHERE username = ?", (row["username"],))

    # -- site settings and sessions (admin only; the API layer checks the caller)

    def settings(self) -> Dict[str, object]:
        values: Dict[str, object] = dict(SITE_DEFAULTS)
        with self._connect() as conn:
            for row in conn.execute("SELECT key, value FROM site_settings"):
                if row["key"] in SITE_DEFAULTS:
                    try:
                        values[row["key"]] = json.loads(row["value"])
                    except ValueError:
                        pass
        return values

    def update_settings(self, **changes: object) -> Dict[str, object]:
        unknown = set(changes) - set(SITE_DEFAULTS)
        if unknown:
            raise UserError(f"Unknown setting: {', '.join(sorted(unknown))}.")
        with self._lock, self._connect() as conn:
            for key, value in changes.items():
                conn.execute(
                    "INSERT INTO site_settings (key, value) VALUES (?, ?)"
                    " ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                    (key, json.dumps(value)),
                )
        return self.settings()

    def sign_out(self, username: Optional[str] = None, *, keep: Optional[str] = None) -> int:
        """End sessions by bumping token_version: one account, or everyone except ``keep``."""
        with self._lock, self._connect() as conn:
            if username is not None:
                cur = conn.execute(
                    "UPDATE users SET token_version = token_version + 1 WHERE username = ?",
                    (username.strip().lower(),),
                )
            else:
                cur = conn.execute(
                    "UPDATE users SET token_version = token_version + 1 WHERE username != ?",
                    ((keep or "").strip().lower(),),
                )
            return int(cur.rowcount)

    # -- first run

    def ensure_admin(self) -> None:
        """Create the first administrator when there are no accounts at all."""
        if self.count() > 0:
            return
        username = (os.getenv("DEMANDWISE_ADMIN_USERNAME") or "demandwise").strip().lower()
        password = os.getenv("DEMANDWISE_ADMIN_PASSWORD")
        generated = not password
        if generated:
            password = secrets.token_urlsafe(12)
        self.create(username=username, name=username.capitalize(), password=password, role="admin")
        if generated:
            pw_file = settings.artifacts_dir / ".demandwise_admin_password"
            try:
                pw_file.write_text(f"username: {username}\npassword: {password}\n", encoding="utf-8")
            except OSError:
                pass
            logger.warning(
                "Created the first administrator '%s'. Password: %s (also saved in %s). "
                "Sign in and change it in the Users page.",
                username,
                password,
                pw_file,
            )


@lru_cache(maxsize=1)
def user_store() -> UserStore:
    path = os.getenv("DEMANDWISE_USERS_DB") or str(settings.artifacts_dir / "demandwise_users.db")
    store = UserStore(Path(path))
    store.ensure_admin()
    return store


def authenticate(username: str, password: str) -> Optional[User]:
    return user_store().authenticate(username, password)


# ---------------------------------------------------------------- tokens


@lru_cache(maxsize=1)
def _secret_key() -> bytes:
    env = os.getenv("DEMANDWISE_SECRET_KEY")
    if env:
        return env.encode("utf-8")
    key_file: Path = settings.artifacts_dir / ".demandwise_secret"
    try:
        if key_file.exists():
            return key_file.read_text(encoding="utf-8").strip().encode("utf-8")
        key = secrets.token_hex(32)
        key_file.parent.mkdir(parents=True, exist_ok=True)
        key_file.write_text(key, encoding="utf-8")
        return key.encode("utf-8")
    except OSError:
        # Read-only filesystem: fall back to a per-process key (tokens end on restart).
        return secrets.token_hex(32).encode("utf-8")


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _unb64(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def create_token(user: User, ttl: int = TOKEN_TTL_SECONDS) -> tuple[str, int]:
    expires_at = int(time.time()) + ttl
    claims = {"sub": user.username, "ver": user.token_version, "exp": expires_at}
    payload = _b64(json.dumps(claims, separators=(",", ":")).encode())
    signature = _b64(hmac.new(_secret_key(), payload.encode("ascii"), hashlib.sha256).digest())
    return f"{payload}.{signature}", expires_at


def decode_token(token: str) -> User:
    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Your session has expired or is invalid. Please sign in again.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload_b64, signature_b64 = token.split(".", 1)
        expected = hmac.new(_secret_key(), payload_b64.encode("ascii"), hashlib.sha256).digest()
        if not hmac.compare_digest(expected, _unb64(signature_b64)):
            raise unauthorized
        payload = json.loads(_unb64(payload_b64))
    except HTTPException:
        raise
    except Exception:
        raise unauthorized
    if int(payload.get("exp", 0)) < time.time():
        raise unauthorized
    user = user_store().get(str(payload.get("sub", "")))
    # The account must still exist and not have had its password or role changed since.
    if user is None or user.token_version != payload.get("ver"):
        raise unauthorized
    return user


# ---------------------------------------------------------------- FastAPI dependencies

_bearer = HTTPBearer(auto_error=False)


async def get_current_user(credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer)) -> User:
    """Require a valid bearer token and remember the user for audit logging."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Please sign in to use DemandWise.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    user = decode_token(credentials.credentials)
    if user.role != "admin" and user_store().settings().get("maintenance"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=MAINTENANCE_MESSAGE,
            headers={"WWW-Authenticate": "Bearer"},
        )
    current_user.set(user)
    return user


async def require_admin(user: User = Depends(get_current_user)) -> User:
    """Admin-only routes answer 404 to everyone else, so they stay invisible."""
    if not user.can("users:manage"):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not Found")
    return user

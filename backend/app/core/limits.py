"""Small in-memory limits that protect a hosted copy of DemandWise.

* ``RateLimiter`` counts events per key in a sliding time window. It slows down
  password guessing (failed sign-ins) and mass account creation (sign-ups).
  Counts live in memory, so they reset when the server restarts; that is fine
  for a single small server.
* ``sign_up_allowed`` and ``max_upload_bytes`` read their settings from the
  environment on every call, so they can be changed without code changes.
"""

from __future__ import annotations

import math
import os
import threading
import time
from collections import defaultdict, deque
from typing import Deque, Dict


class RateLimiter:
    def __init__(self, limit: int, window_seconds: int):
        self.limit = limit
        self.window = window_seconds
        self._events: Dict[str, Deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def _trim(self, key: str, now: float) -> Deque[float]:
        events = self._events[key]
        while events and events[0] <= now - self.window:
            events.popleft()
        if not events:
            self._events.pop(key, None)
            return deque()
        return events

    def retry_after(self, key: str) -> int:
        """Seconds until ``key`` may try again; 0 when it is not blocked."""
        now = time.monotonic()
        with self._lock:
            events = self._trim(key, now)
            if len(events) < self.limit:
                return 0
            return max(1, math.ceil(events[0] + self.window - now))

    def hit(self, key: str) -> None:
        now = time.monotonic()
        with self._lock:
            self._trim(key, now)
            self._events[key].append(now)

    def reset(self, key: str) -> None:
        with self._lock:
            self._events.pop(key, None)


def _env_int(name: str, default: int) -> int:
    try:
        return max(1, int(os.getenv(name, str(default))))
    except ValueError:
        return default


# Wrong passwords allowed per account, and per address, in 15 minutes.
failed_sign_ins_per_account = RateLimiter(limit=_env_int("DEMANDWISE_SIGNIN_FAILURES_PER_ACCOUNT", 5), window_seconds=15 * 60)
failed_sign_ins_per_address = RateLimiter(limit=_env_int("DEMANDWISE_SIGNIN_FAILURES_PER_ADDRESS", 20), window_seconds=15 * 60)
# New accounts allowed per address per hour.
sign_ups_per_address = RateLimiter(limit=_env_int("DEMANDWISE_SIGNUPS_PER_HOUR", 5), window_seconds=60 * 60)


def wait_message(seconds: int) -> str:
    minutes = max(1, math.ceil(seconds / 60))
    return f"Too many attempts. Please try again in {minutes} minute{'s' if minutes != 1 else ''}."


def sign_up_allowed() -> bool:
    """``DEMANDWISE_ALLOW_SIGNUP=false`` turns off self sign-up (default: on)."""
    return os.getenv("DEMANDWISE_ALLOW_SIGNUP", "true").strip().lower() not in ("false", "0", "no", "off")


def max_upload_bytes() -> int:
    """Largest CSV upload accepted, from ``DEMANDWISE_MAX_UPLOAD_MB`` (default 25 MB)."""
    try:
        mb = float(os.getenv("DEMANDWISE_MAX_UPLOAD_MB", "25"))
    except ValueError:
        mb = 25.0
    return int(max(mb, 0.001) * 1024 * 1024)

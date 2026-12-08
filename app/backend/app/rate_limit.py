"""Small in-memory rate limiter for credential-issuing endpoints.

Two independent counters per request window:

- Per-source: every request to a protected endpoint, keyed on the client
  address. Generous, so users sharing a NAT/office network are not locked
  out by each other's traffic.
- Per-account: failed credential checks only, keyed on the normalized login
  email. Strict, so distributed credential stuffing against one account is
  throttled; a successful sign-in is never penalized.

Client address: the rightmost X-Forwarded-For entry. Render's edge appends
the real peer address last, so client-supplied XFF values cannot spoof it
(they land to the left). When no header is present the direct peer
(request.client.host) is used, so hitting the origin directly does not
bypass limiting. Forwarded headers are never trusted blindly.

Limits: counters live in process memory, which is correct for the single
uvicorn worker / single Render instance we run. If the service is scaled
horizontally, move the counters to a shared store (e.g. Redis); each
instance otherwise sees only its own fraction of the traffic.
"""
import threading
import time

from fastapi import HTTPException, Request, status

from .config import settings

_lock = threading.Lock()
_source_hits: dict[str, list[float]] = {}
_account_hits: dict[str, list[float]] = {}

# Hard ceiling on distinct keys held in memory. When exceeded, every expired
# entry is dropped; worst case a source's window restarts, which is the same
# behavior as after the window elapses naturally.
_MAX_KEYS = 10_000


def _sweep(hits_map: dict, now: float, window: float) -> None:
    if len(hits_map) <= _MAX_KEYS:
        return
    for key in [k for k, v in hits_map.items() if not v or now - v[-1] >= window]:
        del hits_map[key]


def source_key(request: Request) -> str:
    xff = request.headers.get("x-forwarded-for")
    if xff:
        return xff.rsplit(",", 1)[-1].strip().lower() or "unknown"
    return (request.client.host if request.client else "unknown").lower()


def _over(hits_map: dict, key: str, limit: int, count: bool = True) -> int | None:
    """Seconds until the window frees, or None. count=False just inspects."""
    now = time.monotonic()
    window = settings.auth_rate_limit_window_seconds
    with _lock:
        _sweep(hits_map, now, window)
        hits = [t for t in hits_map.get(key, []) if now - t < window]
        hits_map[key] = hits
        if len(hits) >= limit:
            return int(window - (now - hits[0])) + 1
        if count:
            hits.append(now)
        return None


def _reject(retry_after: int) -> None:
    raise HTTPException(
        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
        detail="Too many attempts. Please try again later.",
        headers={"Retry-After": str(retry_after)},
    )


def check_source_limit(request: Request) -> None:
    """429 when this source exceeded its request budget for auth endpoints."""
    retry = _over(_source_hits, source_key(request), settings.auth_rate_limit_per_source)
    if retry is not None:
        _reject(retry)


def check_account_limit(email: str) -> None:
    """429 when this account already exceeded its failed-login budget."""
    retry = _over(_account_hits, email.strip().lower(), settings.auth_rate_limit_per_account, count=False)
    if retry is not None:
        _reject(retry)


def record_account_failure(email: str) -> None:
    _over(_account_hits, email.strip().lower(), settings.auth_rate_limit_per_account)


def reset() -> None:
    """Test hook: clear all counters."""
    with _lock:
        _source_hits.clear()
        _account_hits.clear()

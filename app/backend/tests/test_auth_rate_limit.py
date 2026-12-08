"""Auth rate limiting: threshold, spoofing, isolation and recovery."""
import pytest

from app import rate_limit
from app.config import settings
from tests.conftest import signup

PASSWORD = "password123"


@pytest.fixture(autouse=True)
def _reset_limiter():
    rate_limit.reset()
    yield
    rate_limit.reset()


def _limits(monkeypatch, source=30, account=10, window=300):
    monkeypatch.setattr(settings, "auth_rate_limit_per_source", source)
    monkeypatch.setattr(settings, "auth_rate_limit_per_account", account)
    monkeypatch.setattr(settings, "auth_rate_limit_window_seconds", window)


def _login(client, email, password=PASSWORD, headers=None):
    return client.post("/auth/login", json={"email": email, "password": password}, headers=headers)


def test_failed_logins_hit_account_limit(client, monkeypatch):
    _limits(monkeypatch, account=3)
    signup(client)
    for _ in range(3):
        assert _login(client, "student@sfsu.edu", "wrongpass1").status_code == 401
    blocked = _login(client, "student@sfsu.edu", "wrongpass1")
    assert blocked.status_code == 429
    assert int(blocked.headers["retry-after"]) > 0
    assert blocked.json()["detail"] == "Too many attempts. Please try again later."


def test_account_limit_does_not_reveal_valid_credentials(client, monkeypatch):
    """Even correct credentials are refused past the account limit, with the
    same generic 429 — no confirmation that the password was right."""
    _limits(monkeypatch, account=2)
    signup(client)
    assert _login(client, "student@sfsu.edu", "wrongpass1").status_code == 401
    assert _login(client, "student@sfsu.edu", "wrongpass1").status_code == 401
    assert _login(client, "student@sfsu.edu").status_code == 429


def test_account_limit_isolated_per_email(client, monkeypatch):
    _limits(monkeypatch, account=2)
    signup(client)
    signup(client, email="other@sfsu.edu")
    assert _login(client, "student@sfsu.edu", "wrongpass1").status_code == 401
    assert _login(client, "student@sfsu.edu", "wrongpass1").status_code == 401
    assert _login(client, "student@sfsu.edu", "wrongpass1").status_code == 429
    # A different account on the same source IP is unaffected.
    assert _login(client, "other@sfsu.edu").status_code == 200


def test_account_key_normalizes_email(client, monkeypatch):
    _limits(monkeypatch, account=2)
    signup(client)
    _login(client, "STUDENT@sfsu.edu", "wrongpass1")
    _login(client, " student@sfsu.edu ", "wrongpass1")
    assert _login(client, "student@sfsu.edu", "wrongpass1").status_code == 429


def test_source_limit_throttles_endpoint_requests(client, monkeypatch):
    _limits(monkeypatch, source=5)
    for _ in range(5):
        _login(client, "ghost@sfsu.edu", "wrongpass1")
    assert _login(client, "ghost@sfsu.edu", "wrongpass1").status_code == 429
    # The limit is per endpoint source, not global: other routes still work.
    assert client.get("/health").status_code in (200, 404)


def test_spoofed_forwarded_for_does_not_bypass_source_limit(client, monkeypatch):
    """Leftmost (client-controlled) XFF entries cannot move the counter: only
    the rightmost, proxy-appended address is keyed on."""
    _limits(monkeypatch, source=3)
    real = {"X-Forwarded-For": "10.0.0.1"}
    for _ in range(3):
        _login(client, "ghost@sfsu.edu", "wrongpass1", headers=real)
    # Spoofing a different leftmost value keeps the same rightmost bucket.
    spoofed = {"X-Forwarded-For": "203.0.113.9, 10.0.0.1"}
    assert _login(client, "ghost@sfsu.edu", "wrongpass1", headers=spoofed).status_code == 429
    # A genuinely different rightmost source has its own budget.
    other = {"X-Forwarded-For": "10.0.0.2"}
    assert _login(client, "ghost@sfsu.edu", "wrongpass1", headers=other).status_code == 401


def test_signup_is_source_limited(client, monkeypatch):
    _limits(monkeypatch, source=3)
    for i in range(3):
        signup(client, email=f"user{i}@sfsu.edu")
    response = client.post(
        "/auth/signup",
        json={"name": "N", "email": "blocked@sfsu.edu", "password": PASSWORD},
    )
    assert response.status_code == 429


def test_malformed_and_empty_forwarded_headers_fall_back_safely(client, monkeypatch):
    _limits(monkeypatch, source=2)
    for headers in ({"X-Forwarded-For": ""}, {"X-Forwarded-For": "   "},
                    {"X-Forwarded-For": "not-an-ip,, ,"}):
        _login(client, "ghost@sfsu.edu", "wrongpass1", headers=headers)
    # Malformed rightmost values collapse into one bucket, then limit applies.
    assert _login(client, "ghost@sfsu.edu", "wrongpass1",
                  headers={"X-Forwarded-For": "another-bad,,"}).status_code == 429


def test_counters_are_bounded_and_expired_keys_swept(client, monkeypatch):
    _limits(monkeypatch, source=2, window=300)
    import time
    monkeypatch.setattr(time, "monotonic", lambda: 1000.0)
    for i in range(5):
        _login(client, f"u{i}@sfsu.edu", "wrongpass1", headers={"X-Forwarded-For": f"10.0.0.{i}"})
    monkeypatch.setattr(rate_limit, "_MAX_KEYS", 3)
    monkeypatch.setattr(time, "monotonic", lambda: 2000.0)
    _login(client, "new@sfsu.edu", "wrongpass1", headers={"X-Forwarded-For": "10.9.9.9"})
    assert len(rate_limit._source_hits) <= 3


def test_window_recovers(client, monkeypatch):
    _limits(monkeypatch, account=1, window=300)
    signup(client)
    assert _login(client, "student@sfsu.edu", "wrongpass1").status_code == 401
    assert _login(client, "student@sfsu.edu", "wrongpass1").status_code == 429

    import time
    real_monotonic = time.monotonic
    monkeypatch.setattr(time, "monotonic", lambda: real_monotonic() + 400)
    assert _login(client, "student@sfsu.edu", "wrongpass1").status_code == 401

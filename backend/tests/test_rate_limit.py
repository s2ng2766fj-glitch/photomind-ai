from __future__ import annotations

import asyncio
from datetime import UTC, datetime
from types import SimpleNamespace

import pytest
from starlette.requests import Request
from fastapi.testclient import TestClient

from app.core import rate_limit
from app.core.concurrency import AsyncSlotPool, require_ai_slot, require_analysis_slot
from app.core.config import Settings
from app.core.errors import PublicAPIError
from app.core.request_limits import AnalysisRequestBodyLimitMiddleware
from app.core.rate_limit import (
    RedisRateLimiter,
    RedisUnavailable,
    WindowLimit,
    _daily_window,
    reserve_request,
    resolve_client_ip,
)
from app.main import app
from app.services.zhipu_analysis import get_zhipu_analysis_service


class MockRedis:
    """Atomic in-memory stand-in for the Lua contract; no Redis server is contacted."""

    def __init__(self) -> None:
        self.counts: dict[str, int] = {}
        self.ttls: dict[str, int] = {}
        self.lock = asyncio.Lock()
        self.calls = 0

    async def eval(self, _script: str, key_count: int, *args: int | str) -> list[int]:
        async with self.lock:
            self.calls += 1
            keys = [str(value) for value in args[:key_count]]
            values = [int(value) for value in args[key_count:]]
            limits = [values[index] for index in range(0, len(values), 2)]
            ttls = [values[index] for index in range(1, len(values), 2)]
            exhausted = [
                index for index, key in enumerate(keys)
                if self.counts.get(key, 0) >= limits[index]
            ]
            if exhausted:
                retry_ms = max(self.ttls.get(keys[index], 1000) for index in exhausted)
                return [0, (retry_ms + 999) // 1000, 0, min(limits[index] for index in exhausted)]

            for index, key in enumerate(keys):
                self.counts[key] = self.counts.get(key, 0) + 1
                self.ttls.setdefault(key, ttls[index])
            remaining = min(
                limits[index] - self.counts[key] for index, key in enumerate(keys)
            )
            return [1, max(1, min(self.ttls[key] for key in keys) // 1000), remaining, min(limits)]


class DownRedis:
    async def eval(self, *_args, **_kwargs):
        raise OSError("private connection detail")


class ProviderSpy:
    def __init__(self) -> None:
        self.called = False

    async def analyze(self, **_kwargs):
        self.called = True
        raise AssertionError("Provider must not run when Redis is unavailable")


def make_request(
    client_ip: str = "192.0.2.10",
    forwarded: str | None = None,
    settings: Settings | None = None,
) -> Request:
    headers = []
    if forwarded is not None:
        headers.append((b"x-forwarded-for", forwarded.encode()))
    request = Request({
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": "POST",
        "scheme": "http",
        "path": "/api/analysis",
        "raw_path": b"/api/analysis",
        "query_string": b"",
        "headers": headers,
        "client": (client_ip, 12345),
        "server": ("testserver", 80),
    })
    request.scope["app"] = SimpleNamespace(state=SimpleNamespace(
        settings=settings or Settings(),
        rate_limiter=RedisRateLimiter(MockRedis()),
        analysis_slots=AsyncSlotPool(2),
        ai_slots=AsyncSlotPool(1),
    ))
    return request


@pytest.fixture
def isolated_limiter() -> tuple[MockRedis, RedisRateLimiter]:
    client = MockRedis()
    return client, RedisRateLimiter(client)


@pytest.mark.anyio
async def test_same_ip_minute_limit_and_retry_after(isolated_limiter):
    _client, limiter = isolated_limiter
    window = [WindowLimit("minute", 60, 2)]
    fixed_now = datetime(2026, 12, 9, 12, 0, tzinfo=UTC)
    assert (await limiter.reserve(scope="analysis", ip="192.0.2.1", windows=window, now=fixed_now)).allowed
    assert (await limiter.reserve(scope="analysis", ip="192.0.2.1", windows=window, now=fixed_now)).allowed
    denied = await limiter.reserve(scope="analysis", ip="192.0.2.1", windows=window, now=fixed_now)
    assert not denied.allowed
    assert denied.retry_after > 0


@pytest.mark.anyio
async def test_hour_limit_and_different_ip_counters(isolated_limiter):
    _client, limiter = isolated_limiter
    windows = [WindowLimit("hour", 3600, 1)]
    now = datetime(2026, 12, 9, 12, 0, tzinfo=UTC)
    assert (await limiter.reserve(scope="analysis", ip="192.0.2.1", windows=windows, now=now)).allowed
    assert not (await limiter.reserve(scope="analysis", ip="192.0.2.1", windows=windows, now=now)).allowed
    assert (await limiter.reserve(scope="analysis", ip="192.0.2.2", windows=windows, now=now)).allowed


@pytest.mark.anyio
async def test_ai_per_ip_daily_and_global_daily_quota(isolated_limiter):
    _client, limiter = isolated_limiter
    now = datetime(2026, 12, 9, 12, 0, tzinfo=UTC)
    daily = [WindowLimit("day", 86_400, 1)]
    assert (await limiter.reserve(scope="ai", ip="192.0.2.1", windows=daily, global_daily_limit=2, now=now)).allowed
    assert not (await limiter.reserve(scope="ai", ip="192.0.2.1", windows=daily, global_daily_limit=2, now=now)).allowed
    assert (await limiter.reserve(scope="ai", ip="192.0.2.2", windows=daily, global_daily_limit=2, now=now)).allowed
    assert not (await limiter.reserve(scope="ai", ip="192.0.2.3", windows=daily, global_daily_limit=2, now=now)).allowed


@pytest.mark.anyio
async def test_global_ai_quota_reservation_is_atomic_under_concurrency(isolated_limiter):
    _client, limiter = isolated_limiter
    now = datetime(2026, 12, 9, 12, 0, tzinfo=UTC)
    windows = [WindowLimit("day", 86_400, 20)]
    results = await asyncio.gather(*[
        limiter.reserve(
            scope="ai", ip=f"192.0.2.{index}", windows=windows,
            global_daily_limit=1, now=now,
        )
        for index in range(1, 9)
    ])
    assert sum(result.allowed for result in results) == 1


@pytest.mark.anyio
async def test_reservation_uses_atomic_script_and_sets_expiry(isolated_limiter):
    client, limiter = isolated_limiter
    now = datetime(2026, 12, 9, 23, 59, 30, tzinfo=UTC)
    result = await limiter.reserve(
        scope="ai", ip="192.0.2.1", windows=[WindowLimit("day", 86_400, 10)],
        global_daily_limit=20, now=now,
    )
    assert result.allowed
    assert client.calls == 1
    assert len(client.ttls) == 2
    assert set(client.ttls.values()) == {30_000}


@pytest.mark.anyio
async def test_utc_natural_day_bucket_resets_at_midnight(isolated_limiter):
    client, limiter = isolated_limiter
    daily = [WindowLimit("day", 86_400, 1)]
    before = datetime(2026, 12, 9, 23, 59, 59, tzinfo=UTC)
    after = datetime(2026, 12, 10, 0, 0, 1, tzinfo=UTC)
    assert _daily_window(before)[0] == "20261209"
    assert _daily_window(after)[0] == "20261210"
    assert (await limiter.reserve(scope="ai", ip="192.0.2.1", windows=daily, now=before)).allowed
    assert (await limiter.reserve(scope="ai", ip="192.0.2.1", windows=daily, now=after)).allowed
    assert len(client.counts) == 2


def test_untrusted_forwarded_for_cannot_change_rate_limit_identity():
    request = make_request(forwarded="203.0.113.99")
    assert resolve_client_ip(request, request.app.state.settings) == "192.0.2.10"


def test_forwarded_for_is_used_only_from_explicit_trusted_proxy():
    settings = Settings(trusted_proxy_cidrs=["10.0.0.0/8"])
    request = make_request(
        client_ip="10.1.2.3", forwarded="198.51.100.7, 10.9.8.7", settings=settings,
    )
    assert resolve_client_ip(request, settings) == "198.51.100.7"


def test_trust_all_proxy_network_is_rejected():
    settings = Settings(trusted_proxy_cidrs=["0.0.0.0/0"])
    request = make_request(client_ip="192.0.2.1", forwarded="198.51.100.8", settings=settings)
    with pytest.raises(PublicAPIError) as error:
        resolve_client_ip(request, settings)
    assert error.value.status_code == 503


@pytest.mark.anyio
async def test_redis_failure_is_fail_closed_and_does_not_expose_details(monkeypatch):
    monkeypatch.undo()
    request = make_request()
    request.app.state.rate_limiter = RedisRateLimiter(DownRedis())
    with pytest.raises(PublicAPIError) as error:
        await reserve_request(
            request, scope="ai", settings=request.app.state.settings,
            limiter=request.app.state.rate_limiter,
        )
    assert error.value.status_code == 503
    assert "private connection detail" not in error.value.message


@pytest.mark.anyio
async def test_rate_limit_error_has_retry_after_headers(monkeypatch):
    monkeypatch.undo()
    client = MockRedis()
    limiter = RedisRateLimiter(client)
    request = make_request()
    request.app.state.rate_limiter = limiter
    settings = Settings(analysis_per_ip_per_minute=1)
    await reserve_request(request, scope="analysis", settings=settings, limiter=limiter)
    with pytest.raises(PublicAPIError) as error:
        await reserve_request(request, scope="analysis", settings=settings, limiter=limiter)
    assert error.value.status_code == 429
    assert int(error.value.headers["Retry-After"]) >= 1
    assert error.value.headers["RateLimit-Remaining"] == "0"


@pytest.mark.anyio
async def test_analysis_concurrency_cap_is_two_and_releases_after_exception():
    request = make_request()
    pool = request.app.state.analysis_slots
    first = require_analysis_slot(request)
    second = require_analysis_slot(request)
    third = require_analysis_slot(request)
    await anext(first)
    await anext(second)
    with pytest.raises(PublicAPIError) as error:
        await anext(third)
    assert error.value.status_code == 503
    with pytest.raises(RuntimeError):
        await first.athrow(RuntimeError("test"))
    replacement = require_analysis_slot(request)
    await anext(replacement)
    await replacement.aclose()
    await second.aclose()
    assert pool._active == 0


@pytest.mark.anyio
async def test_ai_concurrency_cap_is_one_and_releases_analysis_slot_on_failure():
    request = make_request()
    first = require_ai_slot(request)
    second = require_ai_slot(request)
    await anext(first)
    with pytest.raises(PublicAPIError) as error:
        await anext(second)
    assert error.value.code == "ai_capacity_reached"
    assert request.app.state.analysis_slots._active == 1
    await first.aclose()
    assert request.app.state.analysis_slots._active == 0
    assert request.app.state.ai_slots._active == 0


@pytest.mark.anyio
async def test_cancelled_request_releases_analysis_slot():
    request = make_request()
    dependency = require_analysis_slot(request)
    await anext(dependency)
    with pytest.raises(asyncio.CancelledError):
        await dependency.athrow(asyncio.CancelledError())
    assert request.app.state.analysis_slots._active == 0


@pytest.mark.anyio
async def test_ai_request_fails_closed_if_redis_is_missing_even_when_live_calls_are_disabled(monkeypatch):
    monkeypatch.undo()
    request = make_request(settings=Settings(zhipu_live_api_enabled=False))
    request.app.state.rate_limiter = RedisRateLimiter(None)
    with pytest.raises(PublicAPIError) as error:
        await rate_limit.limit_ai_analysis(request)
    assert error.value.status_code == 503


def test_redis_failure_prevents_ai_provider_invocation(monkeypatch):
    monkeypatch.undo()
    old_settings = app.state.settings
    old_limiter = app.state.rate_limiter
    spy = ProviderSpy()
    app.state.settings = Settings(zhipu_live_api_enabled=True)
    app.state.rate_limiter = RedisRateLimiter(DownRedis())
    app.dependency_overrides[get_zhipu_analysis_service] = lambda: spy
    try:
        response = TestClient(app, client=("192.0.2.10", 12345)).post(
            "/api/analysis/ai",
            files={"file": ("photo.jpg", b"not-needed-before-dependency", "image/jpeg")},
        )
    finally:
        app.dependency_overrides.clear()
        app.state.settings = old_settings
        app.state.rate_limiter = old_limiter
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "rate_limiter_unavailable"
    assert not spy.called


def test_api_rate_limit_response_includes_retry_after(monkeypatch):
    monkeypatch.undo()
    old_settings = app.state.settings
    old_limiter = app.state.rate_limiter
    app.state.settings = Settings(analysis_per_ip_per_minute=1)
    app.state.rate_limiter = RedisRateLimiter(MockRedis())
    client = TestClient(app, client=("192.0.2.20", 12345))
    try:
        first = client.post(
            "/api/analysis",
            files={"file": ("unsupported.gif", b"GIF89a", "image/gif")},
        )
        limited = client.post(
            "/api/analysis",
            files={"file": ("unsupported.gif", b"GIF89a", "image/gif")},
        )
    finally:
        app.dependency_overrides.clear()
        app.state.settings = old_settings
        app.state.rate_limiter = old_limiter
    assert first.status_code == 415
    assert limited.status_code == 429
    assert int(limited.headers["retry-after"]) >= 1
    assert limited.headers["ratelimit-remaining"] == "0"


@pytest.mark.anyio
async def test_chunked_analysis_body_is_limited_before_multipart_parser():
    messages = [{"type": "http.request", "body": b"123", "more_body": False}]
    sent = []

    async def receive():
        return messages.pop(0)

    async def send(message):
        sent.append(message)

    async def downstream(scope, receive, send):
        await receive()

    middleware = AnalysisRequestBodyLimitMiddleware(downstream, max_body_bytes=2)
    await middleware({
        "type": "http",
        "method": "POST",
        "path": "/api/analysis",
        "headers": [],
    }, receive, send)
    assert sent[0]["status"] == 413

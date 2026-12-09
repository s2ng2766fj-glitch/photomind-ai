from __future__ import annotations

import hashlib
import ipaddress
import logging
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import Depends, Request

from app.core.config import Settings
from app.core.errors import PublicAPIError

logger = logging.getLogger(__name__)

# Check all buckets before incrementing any of them, then increment the complete
# set in one Redis script. This makes both per-IP and global AI reservations atomic.
_RESERVE_SCRIPT = """
local retry_after = 0
local remaining = 2147483647
local limit = 2147483647
for i, key in ipairs(KEYS) do
  local configured_limit = tonumber(ARGV[(i - 1) * 2 + 1])
  local ttl = tonumber(ARGV[(i - 1) * 2 + 2])
  local count = tonumber(redis.call('GET', key) or '0')
  if count >= configured_limit then
    local current_ttl = redis.call('PTTL', key)
    if current_ttl <= 0 then current_ttl = 1000 end
    if current_ttl > retry_after then retry_after = current_ttl end
    if configured_limit < limit then limit = configured_limit end
  else
    if configured_limit - count - 1 < remaining then
      remaining = configured_limit - count - 1
    end
    if configured_limit < limit then limit = configured_limit end
  end
end
if retry_after > 0 then
  return {0, math.ceil(retry_after / 1000), 0, limit}
end
local reset = 2147483647
for i, key in ipairs(KEYS) do
  local ttl = tonumber(ARGV[(i - 1) * 2 + 2])
  local count = redis.call('INCR', key)
  if count == 1 then redis.call('PEXPIRE', key, ttl) end
  local current_ttl = redis.call('PTTL', key)
  if current_ttl > 0 and current_ttl < reset then reset = current_ttl end
end
if reset == 2147483647 then reset = 1000 end
return {1, math.ceil(reset / 1000), remaining, limit}
"""


class RedisUnavailable(Exception):
    pass


@dataclass(frozen=True)
class WindowLimit:
    name: str
    seconds: int
    limit: int


@dataclass(frozen=True)
class LimitResult:
    allowed: bool
    retry_after: int
    remaining: int
    limit: int


def _daily_window(now: datetime) -> tuple[str, int]:
    utc_now = now.astimezone(UTC)
    next_midnight = (utc_now + timedelta(days=1)).replace(
        hour=0, minute=0, second=0, microsecond=0,
    )
    return utc_now.strftime("%Y%m%d"), max(
        1, int((next_midnight - utc_now).total_seconds() * 1000),
    )


class RedisRateLimiter:
    def __init__(self, client: Any | None) -> None:
        self._client = client

    async def reserve(
        self,
        *,
        scope: str,
        ip: str,
        windows: list[WindowLimit],
        global_daily_limit: int | None = None,
        now: datetime | None = None,
    ) -> LimitResult:
        if self._client is None:
            raise RedisUnavailable("Redis is not configured")

        utc_now = (now or datetime.now(UTC)).astimezone(UTC)
        ip_digest = hashlib.sha256(ip.encode("ascii")).hexdigest()
        keys: list[str] = []
        arguments: list[int] = []
        for window in windows:
            ttl_ms: int
            if window.seconds == 86_400:
                bucket, ttl_ms = _daily_window(utc_now)
            else:
                window_id = int(utc_now.timestamp()) // window.seconds
                bucket = str(window_id)
                # Keep the counter only through the active bucket plus one bucket.
                ttl_ms = (window.seconds * 2) * 1000
            keys.append(f"photomind:ratelimit:{scope}:{ip_digest}:{window.name}:{bucket}")
            arguments.extend((window.limit, ttl_ms))

        if global_daily_limit is not None:
            bucket, ttl_ms = _daily_window(utc_now)
            keys.append(f"photomind:ratelimit:{scope}:global:day:{bucket}")
            arguments.extend((global_daily_limit, ttl_ms))

        try:
            raw = await self._client.eval(_RESERVE_SCRIPT, len(keys), *keys, *arguments)
            return LimitResult(
                allowed=bool(int(raw[0])),
                retry_after=max(1, int(raw[1])),
                remaining=max(0, int(raw[2])),
                limit=max(1, int(raw[3])),
            )
        except Exception as exc:
            logger.error("Shared request limiter unavailable (%s)", type(exc).__name__)
            raise RedisUnavailable("Shared request limiter unavailable") from None


def _trusted_networks(settings: Settings) -> list[ipaddress.IPv4Network | ipaddress.IPv6Network]:
    networks = []
    for raw_cidr in settings.trusted_proxy_cidrs:
        try:
            network = ipaddress.ip_network(raw_cidr, strict=False)
            if network.prefixlen == 0:
                raise ValueError("Trusting every proxy is not allowed")
            networks.append(network)
        except ValueError:
            logger.error("Invalid trusted proxy CIDR configuration")
            raise PublicAPIError(
                status_code=503,
                code="client_ip_unavailable",
                message="Client identity could not be verified.",
            ) from None
    return networks


def _in_networks(address: ipaddress.IPv4Address | ipaddress.IPv6Address, networks: list[Any]) -> bool:
    return any(
        address.version == network.version and address in network
        for network in networks
    )


def resolve_client_ip(request: Request, settings: Settings) -> str:
    """Use the socket peer unless it is explicitly configured as a trusted proxy."""
    peer = request.client.host if request.client else ""
    try:
        peer_address = ipaddress.ip_address(peer)
    except ValueError:
        raise PublicAPIError(
            status_code=503,
            code="client_ip_unavailable",
            message="Client identity could not be verified.",
        ) from None

    forwarded = request.headers.get("x-forwarded-for")
    networks = _trusted_networks(settings)
    if not forwarded or not _in_networks(peer_address, networks):
        # An untrusted X-Forwarded-For is deliberately ignored; clients cannot
        # select their own rate-limit identity by sending this header.
        return peer_address.compressed

    chain: list[ipaddress.IPv4Address | ipaddress.IPv6Address] = []
    try:
        for raw_ip in forwarded.split(","):
            chain.append(ipaddress.ip_address(raw_ip.strip()))
    except ValueError:
        raise PublicAPIError(
            status_code=400,
            code="invalid_forwarded_client_ip",
            message="Client identity could not be verified.",
        ) from None
    if not chain:
        return peer_address.compressed

    # Walk from the app-facing proxy toward the client and skip only explicitly
    # trusted proxy hops. This prevents attacker-prepended XFF values being used.
    for address in reversed(chain):
        if not _in_networks(address, networks):
            return address.compressed
    return chain[0].compressed


def get_rate_limiter(request: Request) -> RedisRateLimiter:
    limiter = getattr(request.app.state, "rate_limiter", None)
    if not isinstance(limiter, RedisRateLimiter):
        raise PublicAPIError(
            status_code=503,
            code="rate_limiter_unavailable",
            message="Request protection is temporarily unavailable.",
        )
    return limiter


def _windows_for(scope: str, settings: Settings, *, ip_daily: bool = False) -> list[WindowLimit]:
    if scope == "analysis":
        result = [
            WindowLimit("minute", 60, settings.analysis_per_ip_per_minute),
            WindowLimit("hour", 3600, settings.analysis_per_ip_per_hour),
        ]
    elif scope == "recommendations":
        result = [
            WindowLimit("minute", 60, settings.recommendations_per_ip_per_minute),
            WindowLimit("hour", 3600, settings.recommendations_per_ip_per_hour),
        ]
    else:
        result = [
            WindowLimit("minute", 60, settings.ai_per_ip_per_minute),
            WindowLimit("hour", 3600, settings.ai_per_ip_per_hour),
        ]
        if ip_daily:
            result.append(WindowLimit("day", 86_400, settings.ai_per_ip_per_day))
    return result


async def reserve_request(
    request: Request,
    *,
    scope: str,
    settings: Settings,
    limiter: RedisRateLimiter,
    include_ai_daily: bool = False,
    windows: list[WindowLimit] | None = None,
) -> None:
    ip = resolve_client_ip(request, settings)
    try:
        result = await limiter.reserve(
            scope=scope,
            ip=ip,
            windows=windows or _windows_for(scope, settings, ip_daily=include_ai_daily),
            global_daily_limit=settings.ai_global_per_day if include_ai_daily else None,
        )
    except RedisUnavailable:
        raise PublicAPIError(
            status_code=503,
            code="rate_limiter_unavailable",
            message="Request protection is temporarily unavailable.",
        ) from None
    if not result.allowed:
        retry = result.retry_after
        raise PublicAPIError(
            status_code=429,
            code=f"{scope}_rate_limited",
            message="Request limit reached. Please wait before trying again.",
            headers={
                "Retry-After": str(retry),
                "RateLimit-Limit": str(result.limit),
                "RateLimit-Remaining": "0",
                "RateLimit-Reset": str(retry),
            },
        )


async def limit_image_analysis(
    request: Request,
) -> None:
    settings: Settings = request.app.state.settings
    limiter = get_rate_limiter(request)
    await reserve_request(
        request, scope="analysis", settings=settings, limiter=limiter,
    )


async def limit_recommendations(
    request: Request,
) -> None:
    settings: Settings = request.app.state.settings
    limiter = get_rate_limiter(request)
    await reserve_request(
        request, scope="recommendations", settings=settings, limiter=limiter,
    )


async def limit_ai_analysis(
    request: Request,
) -> None:
    settings: Settings = request.app.state.settings
    limiter = get_rate_limiter(request)
    await reserve_request(
        request,
        scope="ai",
        settings=settings,
        limiter=limiter,
    )


async def reserve_ai_daily_quota(request: Request) -> None:
    """Atomically consume daily user/global quotas immediately before upstream AI."""
    settings: Settings = request.app.state.settings
    limiter = get_rate_limiter(request)
    await reserve_request(
        request,
        scope="ai",
        settings=settings,
        limiter=limiter,
        windows=[WindowLimit("day", 86_400, settings.ai_per_ip_per_day)],
        include_ai_daily=True,
    )

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator

from fastapi import Request

from app.core.errors import PublicAPIError


class AsyncSlotPool:
    """A non-queuing, process-local gate for a single Uvicorn worker."""

    def __init__(self, capacity: int) -> None:
        self.capacity = capacity
        self._active = 0
        self._lock = asyncio.Lock()

    async def acquire_nowait(self) -> bool:
        async with self._lock:
            if self._active >= self.capacity:
                return False
            self._active += 1
            return True

    async def release(self) -> None:
        async with self._lock:
            if self._active > 0:
                self._active -= 1


def _get_pool(request: Request, name: str) -> AsyncSlotPool:
    pool = getattr(request.app.state, name, None)
    if not isinstance(pool, AsyncSlotPool):
        raise PublicAPIError(
            status_code=503,
            code="resource_protection_unavailable",
            message="Request processing is temporarily unavailable.",
        )
    return pool


async def require_analysis_slot(request: Request) -> AsyncIterator[None]:
    pool = _get_pool(request, "analysis_slots")
    if not await pool.acquire_nowait():
        raise PublicAPIError(
            status_code=503,
            code="analysis_capacity_reached",
            message="Image analysis is busy. Please try again shortly.",
            headers={"Retry-After": "2"},
        )
    try:
        yield
    finally:
        await pool.release()


async def require_ai_slot(request: Request) -> AsyncIterator[None]:
    analysis_pool = _get_pool(request, "analysis_slots")
    ai_pool = _get_pool(request, "ai_slots")
    if not await analysis_pool.acquire_nowait():
        raise PublicAPIError(
            status_code=503,
            code="analysis_capacity_reached",
            message="Image analysis is busy. Please try again shortly.",
            headers={"Retry-After": "2"},
        )
    if not await ai_pool.acquire_nowait():
        await analysis_pool.release()
        raise PublicAPIError(
            status_code=503,
            code="ai_capacity_reached",
            message="AI analysis is busy. Please try again shortly.",
            headers={"Retry-After": "2"},
        )
    try:
        yield
    finally:
        await ai_pool.release()
        await analysis_pool.release()

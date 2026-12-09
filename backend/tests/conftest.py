from __future__ import annotations

import pytest

from app.core import rate_limit
from app.core.rate_limit import (
    limit_ai_analysis,
    limit_image_analysis,
    limit_recommendations,
)
from app.main import app


@pytest.fixture(autouse=True)
def bypass_shared_limit_for_existing_api_tests(monkeypatch: pytest.MonkeyPatch):
    """Keep legacy route tests isolated from Redis; limiter behavior is tested separately."""
    async def allow_request() -> None:
        return None

    for dependency in (limit_image_analysis, limit_recommendations, limit_ai_analysis):
        monkeypatch.setitem(app.dependency_overrides, dependency, allow_request)


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"

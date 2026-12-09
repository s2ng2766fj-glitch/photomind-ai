from __future__ import annotations

from collections.abc import Awaitable, Callable
from typing import Any

from starlette.responses import JSONResponse


class RequestBodyTooLarge(Exception):
    pass


class AnalysisRequestBodyLimitMiddleware:
    """Bound multipart bodies before Starlette spools/parses uploaded files."""

    def __init__(self, app: Any, *, max_body_bytes: int) -> None:
        self.app = app
        self.max_body_bytes = max_body_bytes

    async def __call__(self, scope: dict[str, Any], receive: Callable[..., Awaitable[Any]], send: Callable[..., Awaitable[None]]) -> None:
        protected = (
            scope.get("type") == "http"
            and scope.get("method") == "POST"
            and scope.get("path") in {
                "/api/analysis",
                "/api/analysis/recommendations",
                "/api/analysis/ai",
            }
        )
        if not protected:
            await self.app(scope, receive, send)
            return

        content_length = next(
            (value.decode("latin-1") for key, value in scope.get("headers", [])
             if key.lower() == b"content-length"),
            None,
        )
        if content_length is not None:
            try:
                if int(content_length) > self.max_body_bytes:
                    await self._reject(scope, receive, send)
                    return
            except ValueError:
                response = JSONResponse(
                    status_code=400,
                    content={"error": {"code": "invalid_content_length", "message": "Request size could not be verified."}},
                )
                await response(scope, receive, send)
                return

        received = 0

        async def receive_limited() -> Any:
            nonlocal received
            message = await receive()
            if message.get("type") == "http.request":
                received += len(message.get("body", b""))
                if received > self.max_body_bytes:
                    raise RequestBodyTooLarge
            return message

        try:
            await self.app(scope, receive_limited, send)
        except RequestBodyTooLarge:
            await self._reject(scope, receive, send)

    async def _reject(self, scope: dict[str, Any], receive: Callable[..., Awaitable[Any]], send: Callable[..., Awaitable[None]]) -> None:
        response = JSONResponse(
            status_code=413,
            content={"error": {"code": "request_body_too_large", "message": "Uploaded request exceeds the allowed size."}},
        )
        await response(scope, receive, send)

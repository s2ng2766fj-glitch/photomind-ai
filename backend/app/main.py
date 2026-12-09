from contextlib import asynccontextmanager
import asyncio

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from redis.asyncio import Redis

from app import __version__
from app.api.router import api_router
from app.core.config import get_settings
from app.core.exception_handlers import register_exception_handlers
from app.core.concurrency import AsyncSlotPool
from app.core.rate_limit import RedisRateLimiter
from app.core.request_limits import AnalysisRequestBodyLimitMiddleware

settings = get_settings()


@asynccontextmanager
async def lifespan(application: FastAPI):
    redis_client = None
    if settings.redis_url:
        redis_client = Redis.from_url(
            settings.redis_url.get_secret_value(),
            decode_responses=True,
            socket_connect_timeout=2,
            socket_timeout=3,
            health_check_interval=30,
        )
    application.state.redis_client = redis_client
    application.state.settings = settings
    application.state.rate_limiter = (
        RedisRateLimiter(redis_client) if redis_client is not None else None
    )
    application.state.analysis_slots = AsyncSlotPool(settings.analysis_max_concurrent)
    application.state.ai_slots = AsyncSlotPool(settings.ai_max_concurrent)
    try:
        yield
    finally:
        if redis_client is not None:
            await redis_client.aclose()

app = FastAPI(
    title=settings.app_name,
    version=__version__,
    description="Backend API for PhotoMind AI.",
    lifespan=lifespan,
)

# Make resource gates available even to ASGI clients that do not drive lifespan
# events (for example, lightweight tests). Production lifespan replaces these
# with the configured instances before serving requests.
app.state.settings = settings
app.state.redis_client = None
app.state.rate_limiter = RedisRateLimiter(None)
app.state.analysis_slots = AsyncSlotPool(settings.analysis_max_concurrent)
app.state.ai_slots = AsyncSlotPool(settings.ai_max_concurrent)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)
app.add_middleware(
    AnalysisRequestBodyLimitMiddleware,
    max_body_bytes=settings.max_upload_size_mb * 1024 * 1024 + 256 * 1024,
)

register_exception_handlers(app)
app.include_router(api_router, prefix=settings.api_prefix)


@app.middleware("http")
async def analysis_request_deadline(request: Request, call_next):
    protected_paths = {
        "/api/analysis",
        "/api/analysis/recommendations",
        "/api/analysis/ai",
    }
    if request.method != "POST" or request.url.path not in protected_paths:
        return await call_next(request)
    try:
        async with asyncio.timeout(settings.analysis_request_timeout_seconds):
            return await call_next(request)
    except TimeoutError:
        return JSONResponse(
            status_code=504,
            content={
                "error": {
                    "code": "analysis_request_timeout",
                    "message": "Image analysis exceeded the request time limit.",
                }
            },
        )


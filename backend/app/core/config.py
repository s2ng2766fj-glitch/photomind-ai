import os
from functools import lru_cache

from pydantic import BaseModel, Field, SecretStr


class Settings(BaseModel):
    app_name: str = "PhotoMind AI"
    service_name: str = "PhotoMind AI Backend"
    app_env: str = "development"
    api_prefix: str = "/api"
    max_upload_size_mb: int = Field(default=20, ge=1, le=100)
    gemini_api_key: SecretStr | None = None
    gemini_model: str = "gemini-3.8-flash"
    gemini_fallback_model: str = "gemini-3.1-flash-lite"
    gemini_live_api_enabled: bool = False
    gemini_free_tier_confirmed: bool = False
    gemini_timeout_seconds: int = Field(default=60, ge=10, le=180)
    gemini_max_output_tokens: int = Field(default=4096, ge=512, le=8192)
    cors_origins: list[str] = Field(
        default_factory=lambda: [
            "http://localhost:5173",
            "http://127.0.0.1:5173",
        ]
    )


def _get_cors_origins() -> list[str]:
    raw_origins = os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    )
    return [origin.strip() for origin in raw_origins.split(",") if origin.strip()]


def _get_bool(name: str, default: bool = False) -> bool:
    raw_value = os.getenv(name)
    if raw_value is None:
        return default
    return raw_value.strip().lower() in {"1", "true", "yes", "on"}


@lru_cache
def get_settings() -> Settings:
    raw_api_key = os.getenv("GEMINI_API_KEY", "").strip()
    return Settings(
        app_env=os.getenv("APP_ENV", "development"),
        max_upload_size_mb=int(os.getenv("MAX_UPLOAD_SIZE_MB", "20")),
        cors_origins=_get_cors_origins(),
        gemini_api_key=SecretStr(raw_api_key) if raw_api_key else None,
        gemini_model=os.getenv("GEMINI_MODEL", "gemini-3.8-flash").strip(),
        gemini_fallback_model=os.getenv(
            "GEMINI_FALLBACK_MODEL", "gemini-3.1-flash-lite"
        ).strip(),
        gemini_live_api_enabled=_get_bool("GEMINI_LIVE_API_ENABLED"),
        gemini_free_tier_confirmed=_get_bool("GEMINI_FREE_TIER_CONFIRMED"),
        gemini_timeout_seconds=int(os.getenv("GEMINI_TIMEOUT_SECONDS", "60")),
        gemini_max_output_tokens=int(
            os.getenv("GEMINI_MAX_OUTPUT_TOKENS", "4096")
        ),
    )


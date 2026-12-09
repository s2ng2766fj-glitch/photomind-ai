import os
from functools import lru_cache

from pydantic import BaseModel, Field, SecretStr


class Settings(BaseModel):
    app_name: str = "PhotoMind AI"
    service_name: str = "PhotoMind AI Backend"
    app_env: str = "development"
    api_prefix: str = "/api"
    max_upload_size_mb: int = Field(default=20, ge=1, le=100)
    redis_url: SecretStr | None = None
    trusted_proxy_cidrs: list[str] = Field(default_factory=list)
    analysis_max_concurrent: int = Field(default=2, ge=1, le=32)
    ai_max_concurrent: int = Field(default=1, ge=1, le=16)
    analysis_request_timeout_seconds: int = Field(default=90, ge=10, le=300)
    analysis_per_ip_per_minute: int = Field(default=10, ge=1)
    analysis_per_ip_per_hour: int = Field(default=30, ge=1)
    recommendations_per_ip_per_minute: int = Field(default=6, ge=1)
    recommendations_per_ip_per_hour: int = Field(default=20, ge=1)
    ai_per_ip_per_minute: int = Field(default=2, ge=1)
    ai_per_ip_per_hour: int = Field(default=10, ge=1)
    ai_per_ip_per_day: int = Field(default=10, ge=1)
    ai_global_per_day: int = Field(default=20, ge=1)
    zhipu_api_key: SecretStr | None = None
    zhipu_model: str = "glm-4.6v-flash"
    zhipu_base_url: str = "https://open.bigmodel.cn/api/paas/v4"
    zhipu_live_api_enabled: bool = False
    zhipu_timeout_seconds: int = Field(default=60, ge=10, le=180)
    zhipu_max_output_tokens: int = Field(default=4096, ge=512, le=8192)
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


def _get_csv(name: str) -> list[str]:
    raw_value = os.getenv(name, "")
    return [value.strip() for value in raw_value.split(",") if value.strip()]


def _get_bool(name: str, default: bool = False) -> bool:
    raw_value = os.getenv(name)
    if raw_value is None:
        return default
    return raw_value.strip().lower() in {"1", "true", "yes", "on"}


@lru_cache
def get_settings() -> Settings:
    raw_redis_url = os.getenv("REDIS_URL", "").strip()
    raw_zhipu_key = os.getenv("ZHIPU_API_KEY", "").strip()
    raw_api_key = os.getenv("GEMINI_API_KEY", "").strip()
    return Settings(
        app_env=os.getenv("APP_ENV", "development"),
        max_upload_size_mb=int(os.getenv("MAX_UPLOAD_SIZE_MB", "20")),
        redis_url=SecretStr(raw_redis_url) if raw_redis_url else None,
        trusted_proxy_cidrs=_get_csv("TRUSTED_PROXY_CIDRS"),
        analysis_max_concurrent=int(os.getenv("ANALYSIS_MAX_CONCURRENT", "2")),
        ai_max_concurrent=int(os.getenv("AI_MAX_CONCURRENT", "1")),
        analysis_request_timeout_seconds=int(
            os.getenv("ANALYSIS_REQUEST_TIMEOUT_SECONDS", "90")
        ),
        analysis_per_ip_per_minute=int(os.getenv("ANALYSIS_IP_PER_MINUTE", "10")),
        analysis_per_ip_per_hour=int(os.getenv("ANALYSIS_IP_PER_HOUR", "30")),
        recommendations_per_ip_per_minute=int(
            os.getenv("RECOMMENDATIONS_IP_PER_MINUTE", "6")
        ),
        recommendations_per_ip_per_hour=int(
            os.getenv("RECOMMENDATIONS_IP_PER_HOUR", "20")
        ),
        ai_per_ip_per_minute=int(os.getenv("AI_IP_PER_MINUTE", "2")),
        ai_per_ip_per_hour=int(os.getenv("AI_IP_PER_HOUR", "10")),
        ai_per_ip_per_day=int(os.getenv("AI_IP_PER_DAY", "10")),
        ai_global_per_day=int(os.getenv("AI_GLOBAL_PER_DAY", "20")),
        cors_origins=_get_cors_origins(),
        zhipu_api_key=SecretStr(raw_zhipu_key) if raw_zhipu_key else None,
        zhipu_model=os.getenv("ZHIPU_MODEL", "glm-4.6v-flash").strip(),
        zhipu_base_url=os.getenv(
            "ZHIPU_BASE_URL", "https://open.bigmodel.cn/api/paas/v4"
        ).strip().rstrip("/"),
        zhipu_live_api_enabled=_get_bool("ZHIPU_LIVE_API_ENABLED"),
        zhipu_timeout_seconds=int(os.getenv("ZHIPU_TIMEOUT_SECONDS", "60")),
        zhipu_max_output_tokens=int(os.getenv("ZHIPU_MAX_OUTPUT_TOKENS", "4096")),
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


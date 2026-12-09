from __future__ import annotations

import asyncio
from typing import Any

import pytest
from google.genai import errors, types

from app.core.config import Settings
from app.core.errors import PublicAPIError
from app.services.gemini_analysis import GeminiAnalysisService
from app.services.image_analysis import analyze_image_bytes
from tests.ai_factory import make_ai_analysis
from tests.image_factory import make_image_bytes


class FakeModels:
    def __init__(self, response: object = None, error: Exception | None = None) -> None:
        self.response = response
        self.error = error
        self.request: dict[str, Any] | None = None

    async def generate_content(self, **kwargs: Any) -> object:
        self.request = kwargs
        if self.error is not None:
            raise self.error
        return self.response


class FakeClient:
    def __init__(self, models: FakeModels) -> None:
        self.aio = type("FakeAio", (), {"models": models})()


def make_metrics():
    data = make_image_bytes("JPEG")
    return analyze_image_bytes(
        data,
        filename="photo.jpg",
        declared_content_type="image/jpeg",
    )


def make_settings(**overrides: object) -> Settings:
    return Settings.model_validate(
        {
            "gemini_api_key": "test-secret-key",
            "gemini_live_api_enabled": True,
            "gemini_free_tier_confirmed": True,
            **overrides,
        }
    )


def make_response(*, parsed: object = None, text: str | None = None, finish: str = "STOP"):
    content = None
    if text is not None:
        content = types.Content(parts=[types.Part(text=text)], role="model")
    return types.GenerateContentResponse(
        candidates=[types.Candidate(content=content, finish_reason=finish)],
        parsed=parsed,
    )


def run_analysis(service: GeminiAnalysisService):
    return asyncio.run(service.analyze(image_bytes=b"jpeg", metrics=make_metrics()))


def test_gemini_service_sends_inline_image_and_structured_schema() -> None:
    expected = make_ai_analysis()
    models = FakeModels(make_response(parsed=expected))
    service = GeminiAnalysisService(make_settings(), client=FakeClient(models))  # type: ignore[arg-type]

    result = asyncio.run(
        service.analyze(
            image_bytes=b"prepared-jpeg",
            metrics=make_metrics(),
        )
    )

    assert result.analysis == expected
    assert result.model == "gemini-3.8-flash"
    assert models.request is not None
    assert models.request["model"] == "gemini-3.8-flash"
    contents = models.request["contents"]
    assert isinstance(contents[0], str)
    assert "实际图片" in contents[0]
    assert contents[1].inline_data.data == b"prepared-jpeg"
    assert contents[1].inline_data.mime_type == "image/jpeg"
    config = models.request["config"]
    assert config.response_mime_type == "application/json"
    assert config.response_schema is not None
    assert config.tools is None


def test_gemini_service_parses_structured_json() -> None:
    expected = make_ai_analysis()
    response = make_response(text=expected.model_dump_json())
    service = GeminiAnalysisService(
        make_settings(),
        client=FakeClient(FakeModels(response)),  # type: ignore[arg-type]
    )

    result = run_analysis(service)

    assert result.analysis.overall_review.title == "克制的主体表达"


def test_gemini_service_rejects_invalid_json() -> None:
    service = GeminiAnalysisService(
        make_settings(),
        client=FakeClient(FakeModels(make_response(text="not json"))),  # type: ignore[arg-type]
    )

    with pytest.raises(PublicAPIError) as exc_info:
        run_analysis(service)

    assert exc_info.value.code == "gemini_invalid_structure"
    assert exc_info.value.status_code == 502


def test_gemini_service_handles_refusal() -> None:
    service = GeminiAnalysisService(
        make_settings(),
        client=FakeClient(FakeModels(make_response(finish="SAFETY"))),  # type: ignore[arg-type]
    )

    with pytest.raises(PublicAPIError) as exc_info:
        run_analysis(service)

    assert exc_info.value.code == "gemini_refused"
    assert exc_info.value.status_code == 422


def test_gemini_service_handles_timeout() -> None:
    service = GeminiAnalysisService(
        make_settings(),
        client=FakeClient(FakeModels(error=TimeoutError())),  # type: ignore[arg-type]
    )

    with pytest.raises(PublicAPIError) as exc_info:
        run_analysis(service)

    assert exc_info.value.code == "gemini_timeout"
    assert exc_info.value.status_code == 504


@pytest.mark.parametrize(
    ("status_code", "expected_code"),
    [
        (401, "gemini_invalid_api_key"),
        (429, "gemini_rate_limited"),
        (404, "gemini_model_unavailable"),
    ],
)
def test_gemini_service_maps_google_api_errors(
    status_code: int,
    expected_code: str,
) -> None:
    api_error = errors.ClientError(
        status_code,
        {"error": {"code": status_code, "message": "upstream-secret-detail"}},
    )
    service = GeminiAnalysisService(
        make_settings(),
        client=FakeClient(FakeModels(error=api_error)),  # type: ignore[arg-type]
    )

    with pytest.raises(PublicAPIError) as exc_info:
        run_analysis(service)

    assert exc_info.value.code == expected_code
    assert "upstream-secret-detail" not in exc_info.value.message


def test_gemini_service_requires_key_and_free_tier_confirmation() -> None:
    disabled = GeminiAnalysisService(Settings())
    with pytest.raises(PublicAPIError, match="disabled") as disabled_error:
        disabled._get_client()
    assert disabled_error.value.code == "gemini_live_api_disabled"

    missing_key = GeminiAnalysisService(
        Settings(gemini_live_api_enabled=True, gemini_free_tier_confirmed=True)
    )
    with pytest.raises(PublicAPIError, match="not configured") as missing_error:
        missing_key._get_client()
    assert missing_error.value.code == "gemini_not_configured"

    unconfirmed = GeminiAnalysisService(make_settings(gemini_free_tier_confirmed=False))
    with pytest.raises(PublicAPIError, match="Free tier") as tier_error:
        unconfirmed._get_client()
    assert tier_error.value.code == "gemini_free_tier_unconfirmed"


def test_public_error_does_not_expose_api_key() -> None:
    secret = "must-never-appear-in-response"
    service = GeminiAnalysisService(
        make_settings(gemini_api_key=secret),
        client=FakeClient(
            FakeModels(
                error=errors.ClientError(
                    401,
                    {"error": {"code": 401, "message": "invalid key"}},
                )
            )
        ),  # type: ignore[arg-type]
    )

    with pytest.raises(PublicAPIError) as exc_info:
        run_analysis(service)

    assert secret not in exc_info.value.message

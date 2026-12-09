from __future__ import annotations

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import app
from app.services.gemini_analysis import (
    GeminiAnalysisService,
    GeminiAnalysisResult,
    get_gemini_analysis_service,
)
from tests.ai_factory import make_ai_analysis
from tests.image_factory import make_image_bytes


class SuccessfulGeminiService:
    def __init__(self) -> None:
        self.received_image: bytes | None = None

    async def analyze(self, *, image_bytes: bytes, metrics):
        self.received_image = image_bytes
        assert metrics.image_info.format == "JPEG"
        return GeminiAnalysisResult(
            analysis=make_ai_analysis(),
            model="gemini-3.8-flash",
            elapsed_ms=321,
        )


def test_ai_analysis_api_returns_objective_and_ai_results() -> None:
    fake_service = SuccessfulGeminiService()
    app.dependency_overrides[get_gemini_analysis_service] = lambda: fake_service
    try:
        with TestClient(app) as client:
            data = make_image_bytes("JPEG")
            response = client.post(
                "/api/analysis/ai",
                files={"file": ("photo.jpg", data, "image/jpeg")},
            )
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200
    payload = response.json()
    assert payload["analysis_status"] == "complete"
    assert payload["model"] == "gemini-3.8-flash"
    assert payload["elapsed_ms"] == 321
    assert payload["image_info"]["format"] == "JPEG"
    assert payload["ai_analysis"]["scene"]["category"] == "静物摄影"
    assert fake_service.received_image is not None
    assert fake_service.received_image.startswith(b"\xff\xd8")


def test_ai_analysis_api_validates_image_before_gemini_call() -> None:
    fake_service = SuccessfulGeminiService()
    app.dependency_overrides[get_gemini_analysis_service] = lambda: fake_service
    try:
        with TestClient(app) as client:
            response = client.post(
                "/api/analysis/ai",
                files={"file": ("broken.jpg", b"broken", "image/jpeg")},
            )
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 400
    assert "not a valid, readable image" in response.json()["error"]["message"]
    assert fake_service.received_image is None


def test_ai_analysis_api_does_not_use_mock_when_live_api_is_disabled() -> None:
    disabled_service = GeminiAnalysisService(Settings())
    app.dependency_overrides[get_gemini_analysis_service] = lambda: disabled_service
    try:
        with TestClient(app) as client:
            data = make_image_bytes("JPEG")
            response = client.post(
                "/api/analysis/ai",
                files={"file": ("photo.jpg", data, "image/jpeg")},
            )
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 503
    assert response.json() == {
        "error": {
            "code": "gemini_live_api_disabled",
            "message": (
                "Live Gemini analysis is disabled until the final API "
                "configuration and cost-verification stage."
            ),
        }
    }

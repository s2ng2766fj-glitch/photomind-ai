from fastapi.testclient import TestClient

from app.main import app
from app.services.gemini_analysis import GeminiAnalysisService
from app.services.zhipu_analysis import ZhipuAnalysisService
from tests.image_factory import make_image_bytes


def post_recommendation(client: TestClient, data: bytes, filename: str = "photo.png"):
    return client.post(
        "/api/analysis/recommendations",
        files={"file": (filename, data, "image/png")},
    )


def parameter_value(payload: dict, parameter_id: str) -> float:
    parameter = next(
        item for item in payload["parameters"] if item["parameter_id"] == parameter_id
    )
    return parameter["recommended_value"]


def test_recommendations_api_is_rule_based_and_never_calls_vision_provider(monkeypatch) -> None:
    async def fail_if_called(*_args, **_kwargs):
        raise AssertionError("Vision providers must not be called by the recommendation endpoint")

    monkeypatch.setattr(GeminiAnalysisService, "analyze", fail_if_called)
    monkeypatch.setattr(ZhipuAnalysisService, "analyze", fail_if_called)
    with TestClient(app) as client:
        response = post_recommendation(
            client,
            make_image_bytes("PNG", color=(10, 10, 10)),
        )

    assert response.status_code == 200
    payload = response.json()
    assert payload["recommendation_source"] == "rule_based"
    assert payload["provider"] == "PhotoMind Rule Engine"
    assert len(payload["parameters"]) == 15
    assert parameter_value(payload, "exposure") == 0
    assert parameter_value(payload, "shadows") == 20


def test_recommendations_are_isolated_between_uploaded_images() -> None:
    with TestClient(app) as client:
        dark_response = post_recommendation(
            client,
            make_image_bytes("PNG", color=(10, 10, 10)),
            "dark.png",
        )
        bright_response = post_recommendation(
            client,
            make_image_bytes("PNG", color=(245, 245, 245)),
            "bright.png",
        )

    assert dark_response.status_code == 200
    assert bright_response.status_code == 200
    dark = dark_response.json()
    bright = bright_response.json()
    assert dark["recommendation_id"] != bright["recommendation_id"]
    assert parameter_value(dark, "shadows") == 20
    assert parameter_value(bright, "shadows") == 0
    assert parameter_value(bright, "highlights") == -20


def test_recommendations_api_rejects_corrupted_image() -> None:
    with TestClient(app) as client:
        response = post_recommendation(client, b"corrupted")

    assert response.status_code == 400
    assert "not a valid, readable image" in response.json()["error"]["message"]

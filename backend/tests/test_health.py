from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_check_returns_service_status() -> None:
    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "service": "PhotoMind AI Backend",
        "version": "0.1.0",
    }


def test_unknown_route_uses_unified_error_format() -> None:
    response = client.get("/api/not-found")

    assert response.status_code == 404
    assert response.json() == {
        "error": {
            "code": "http_error",
            "message": "Not Found",
        }
    }


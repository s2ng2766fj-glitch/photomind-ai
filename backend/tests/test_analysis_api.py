import pytest
from fastapi.testclient import TestClient

from app.main import app
from tests.image_factory import make_image_bytes

client = TestClient(app)


@pytest.mark.parametrize(
    ("image_format", "filename", "content_type"),
    [
        ("JPEG", "photo.jpg", "image/jpeg"),
        ("PNG", "photo.png", "image/png"),
        ("WEBP", "photo.webp", "image/webp"),
    ],
)
def test_analysis_accepts_supported_images_without_exif(
    image_format: str,
    filename: str,
    content_type: str,
) -> None:
    data = make_image_bytes(image_format)

    response = client.post(
        "/api/analysis",
        files={"file": (filename, data, content_type)},
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["image_info"]["format"] == image_format
    assert payload["image_info"]["width"] == 48
    assert payload["image_info"]["height"] == 32
    assert payload["image_info"]["file_size_bytes"] == len(data)
    assert len(payload["exposure"]["histogram"]) == 256
    assert sum(payload["exposure"]["histogram"]) == 48 * 32
    assert payload["exif"]["status"] == "unavailable"
    assert "No supported photographic EXIF metadata was found." in payload["warnings"]


def test_analysis_rejects_corrupted_image() -> None:
    response = client.post(
        "/api/analysis",
        files={"file": ("broken.jpg", b"corrupted-image-data", "image/jpeg")},
    )

    assert response.status_code == 400
    assert "not a valid, readable image" in response.json()["error"]["message"]


def test_analysis_rejects_empty_image() -> None:
    response = client.post(
        "/api/analysis",
        files={"file": ("empty.png", b"", "image/png")},
    )

    assert response.status_code == 400
    assert response.json()["error"]["message"] == "The uploaded file is empty."


def test_analysis_rejects_unsupported_declared_media_type() -> None:
    response = client.post(
        "/api/analysis",
        files={"file": ("photo.gif", b"GIF89a", "image/gif")},
    )

    assert response.status_code == 415
    assert "Unsupported media type" in response.json()["error"]["message"]


def test_analysis_validates_actual_image_format() -> None:
    gif_data = make_image_bytes("GIF")

    response = client.post(
        "/api/analysis",
        files={"file": ("disguised.png", gif_data, "image/png")},
    )

    assert response.status_code == 415
    assert "Unsupported image format: GIF" in response.json()["error"]["message"]


def test_analysis_rejects_file_larger_than_20_mb() -> None:
    oversized_data = b"x" * (20 * 1024 * 1024 + 1)

    response = client.post(
        "/api/analysis",
        files={"file": ("oversized.jpg", oversized_data, "image/jpeg")},
    )

    assert response.status_code == 413
    assert response.json()["error"]["message"] == (
        "The uploaded image exceeds the 20 MB limit."
    )

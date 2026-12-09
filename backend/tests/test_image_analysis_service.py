import pytest

from io import BytesIO

from PIL import Image

from app.services.image_analysis import (
    ImageAnalysisError,
    analyze_image_bytes,
    prepare_vision_image,
)
from tests.image_factory import make_camera_exif, make_image_bytes


def test_uniform_image_produces_deterministic_metrics() -> None:
    data = make_image_bytes("PNG", size=(10, 10), color=(128, 128, 128))

    result = analyze_image_bytes(
        data,
        filename="uniform.png",
        declared_content_type="image/png",
    )

    assert result.image_info.width == 10
    assert result.image_info.height == 10
    assert result.image_info.format == "PNG"
    assert result.image_info.color_mode == "RGB"
    assert result.exposure.mean_luminance == pytest.approx(128.0)
    assert result.exposure.luminance_std_dev == pytest.approx(0.0)
    assert result.exposure.shadow_pixel_ratio == pytest.approx(0.0)
    assert result.exposure.highlight_pixel_ratio == pytest.approx(0.0)
    assert sum(result.exposure.histogram) == 100
    assert result.exposure.histogram[128] == 100
    assert result.contrast.normalized_rms_contrast == pytest.approx(0.0)
    assert result.sharpness.laplacian_variance == pytest.approx(0.0)
    assert result.color.red.mean == pytest.approx(128.0)
    assert result.color.green.mean == pytest.approx(128.0)
    assert result.color.blue.mean == pytest.approx(128.0)
    assert result.color.average_saturation_percent == pytest.approx(0.0)
    assert result.color.dominant_mean_channel is None
    assert result.exif.status == "unavailable"


def test_exif_is_extracted_and_orientation_is_applied() -> None:
    data = make_image_bytes(
        "JPEG",
        size=(40, 20),
        exif=make_camera_exif(orientation=6),
    )

    result = analyze_image_bytes(
        data,
        filename="oriented.jpg",
        declared_content_type="image/jpeg",
    )

    assert (result.image_info.width, result.image_info.height) == (20, 40)
    assert result.exif.status == "available"
    assert result.exif.camera_make == "PhotoMind Camera Co."
    assert result.exif.camera_model == "Test Camera"
    assert result.exif.lens_model == "Prime 50mm"
    assert result.exif.focal_length_mm == pytest.approx(50.0)
    assert result.exif.aperture_f_number == pytest.approx(2.8)
    assert result.exif.exposure_time_seconds == pytest.approx(1 / 125)
    assert result.exif.shutter_speed == "1/125 s"
    assert result.exif.iso == 200
    assert result.exif.captured_at == "2026-12-08T15:00:00"
    assert "EXIF orientation was applied before pixel analysis." in result.warnings


def test_invalid_image_bytes_raise_clear_analysis_error() -> None:
    with pytest.raises(ImageAnalysisError, match="not a valid, readable image"):
        analyze_image_bytes(
            b"not-an-image",
            filename="broken.jpg",
            declared_content_type="image/jpeg",
        )


def test_decoded_pixel_safety_limit_is_checked_before_analysis(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    data = make_image_bytes("PNG", size=(10, 10))
    monkeypatch.setattr("app.services.image_analysis.MAX_DECODED_PIXELS", 50)

    with pytest.raises(ImageAnalysisError, match="50 megapixel safety limit") as exc_info:
        analyze_image_bytes(
            data,
            filename="large-dimensions.png",
            declared_content_type="image/png",
        )

    assert exc_info.value.status_code == 413


def test_vision_image_copy_is_oriented_scaled_and_encoded_as_jpeg() -> None:
    data = make_image_bytes(
        "JPEG",
        size=(2400, 1200),
        exif=make_camera_exif(orientation=6),
    )

    prepared = prepare_vision_image(data)

    with Image.open(BytesIO(prepared)) as image:
        assert image.format == "JPEG"
        assert image.mode == "RGB"
        assert image.size == (1024, 2048)

from __future__ import annotations

import warnings as python_warnings
from datetime import datetime
from fractions import Fraction
from io import BytesIO
from pathlib import Path
from typing import Any

import cv2
import numpy as np
from PIL import ExifTags, Image, ImageOps, UnidentifiedImageError

from app.schemas.analysis import (
    ChannelStatistics,
    ColorMetrics,
    ContrastMetrics,
    ExifMetadata,
    ExposureMetrics,
    ImageAnalysisResponse,
    ImageInfo,
    SharpnessMetrics,
)

SUPPORTED_IMAGE_FORMATS = {"JPEG", "PNG", "WEBP"}
FORMAT_CONTENT_TYPES = {
    "JPEG": {"image/jpeg", "image/jpg"},
    "PNG": {"image/png"},
    "WEBP": {"image/webp"},
}
MAX_DECODED_PIXELS = 50_000_000
SHADOW_THRESHOLD = 30
HIGHLIGHT_THRESHOLD = 225
VISION_IMAGE_MAX_EDGE = 2048


class ImageAnalysisError(Exception):
    def __init__(self, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def _round(value: float, digits: int = 4) -> float:
    return round(float(value), digits)


def _safe_filename(filename: str | None) -> str:
    if not filename:
        return "uploaded-image"
    cleaned = Path(filename.replace("\\", "/")).name.strip()
    return cleaned or "uploaded-image"


def _number(value: Any) -> float | None:
    if value is None:
        return None
    try:
        return float(value)
    except (TypeError, ValueError, ZeroDivisionError):
        return None


def _text(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, bytes):
        value = value.decode("utf-8", errors="replace")
    text = str(value).strip().strip("\x00")
    return text or None


def _all_exif_values(exif: Image.Exif) -> dict[int, Any]:
    values = dict(exif.items())
    try:
        values.update(exif.get_ifd(ExifTags.IFD.Exif))
    except (KeyError, TypeError, ValueError):
        pass
    return values


def _format_shutter_speed(seconds: float | None) -> str | None:
    if seconds is None or seconds <= 0:
        return None
    if seconds >= 1:
        return f"{seconds:g} s"
    fraction = Fraction(seconds).limit_denominator(100_000)
    return f"{fraction.numerator}/{fraction.denominator} s"


def _normalize_capture_date(value: Any) -> str | None:
    raw_value = _text(value)
    if not raw_value:
        return None
    try:
        return datetime.strptime(raw_value, "%Y:%m:%d %H:%M:%S").isoformat()
    except ValueError:
        return raw_value


def _extract_exif(exif: Image.Exif) -> ExifMetadata:
    values = _all_exif_values(exif)
    exposure_time = _number(values.get(33434))
    iso_value = _number(values.get(34855))

    metadata = ExifMetadata(
        status="unavailable",
        camera_make=_text(values.get(271)),
        camera_model=_text(values.get(272)),
        lens_model=_text(values.get(42036)),
        focal_length_mm=_number(values.get(37386)),
        aperture_f_number=_number(values.get(33437)),
        exposure_time_seconds=exposure_time,
        shutter_speed=_format_shutter_speed(exposure_time),
        iso=round(iso_value) if iso_value is not None else None,
        captured_at=_normalize_capture_date(values.get(36867) or values.get(306)),
    )

    has_requested_metadata = any(
        value is not None
        for field_name, value in metadata.model_dump().items()
        if field_name != "status"
    )
    if has_requested_metadata:
        metadata.status = "available"
    return metadata


def _verify_image(data: bytes) -> str:
    try:
        with python_warnings.catch_warnings():
            python_warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(BytesIO(data)) as image:
                detected_format = image.format
                width, height = image.size
                if width * height > MAX_DECODED_PIXELS:
                    raise ImageAnalysisError(
                        "The decoded image exceeds the 50 megapixel safety limit.",
                        status_code=413,
                    )
                image.verify()
    except Image.DecompressionBombError as exc:
        raise ImageAnalysisError(
            "The image dimensions are too large to process safely.",
            status_code=413,
        ) from exc
    except Image.DecompressionBombWarning as exc:
        raise ImageAnalysisError(
            "The image dimensions are too large to process safely.",
            status_code=413,
        ) from exc
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError) as exc:
        raise ImageAnalysisError(
            "The uploaded file is not a valid, readable image or is corrupted."
        ) from exc

    if detected_format not in SUPPORTED_IMAGE_FORMATS:
        display_format = detected_format or "unknown"
        raise ImageAnalysisError(
            f"Unsupported image format: {display_format}. Use JPG, JPEG, PNG, or WEBP.",
            status_code=415,
        )
    return detected_format


def _prepare_rgb_image(
    data: bytes,
    detected_format: str,
) -> tuple[Image.Image, str, ExifMetadata, list[str]]:
    analysis_warnings: list[str] = []
    source: Image.Image | None = None
    try:
        with python_warnings.catch_warnings():
            python_warnings.simplefilter("error", Image.DecompressionBombWarning)
            source = Image.open(BytesIO(data))
            width, height = source.size
            if width * height > MAX_DECODED_PIXELS:
                source.close()
                raise ImageAnalysisError(
                    "The decoded image exceeds the 50 megapixel safety limit.",
                    status_code=413,
                )
            source.load()
    except (Image.DecompressionBombError, Image.DecompressionBombWarning) as exc:
        if source is not None:
            source.close()
        raise ImageAnalysisError(
            "The image dimensions are too large to process safely.",
            status_code=413,
        ) from exc
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError) as exc:
        if source is not None:
            source.close()
        raise ImageAnalysisError(
            "The uploaded image could not be decoded and may be corrupted."
        ) from exc

    if source is None:
        raise ImageAnalysisError("The uploaded image could not be decoded.")

    try:
        original_mode = source.mode
        exif = source.getexif()
        orientation = exif.get(274)
        exif_metadata = _extract_exif(exif)
        oriented = ImageOps.exif_transpose(source)

        width, height = oriented.size
        if width <= 0 or height <= 0:
            raise ImageAnalysisError("The uploaded image has invalid dimensions.")
        if width * height > MAX_DECODED_PIXELS:
            raise ImageAnalysisError(
                "The decoded image exceeds the 50 megapixel safety limit.",
                status_code=413,
            )

        has_transparency = (
            oriented.mode in {"RGBA", "LA"}
            or (oriented.mode == "P" and "transparency" in oriented.info)
        )
        if has_transparency:
            rgba_image = oriented.convert("RGBA")
            neutral_background = Image.new("RGBA", rgba_image.size, (127, 127, 127, 255))
            rgb_image = Image.alpha_composite(neutral_background, rgba_image).convert("RGB")
            analysis_warnings.append(
                "Transparent pixels were composited over neutral gray for analysis."
            )
        else:
            rgb_image = oriented.convert("RGB")

        if orientation not in (None, 1):
            analysis_warnings.append(
                "EXIF orientation was applied before pixel analysis."
            )
        if exif_metadata.status == "unavailable":
            analysis_warnings.append("No supported photographic EXIF metadata was found.")

        if detected_format == "JPEG" and original_mode not in {"RGB", "L"}:
            analysis_warnings.append(
                f"The source color mode ({original_mode}) was converted to RGB for analysis."
            )

        return rgb_image, original_mode, exif_metadata, analysis_warnings
    finally:
        source.close()


def _channel_statistics(channel: np.ndarray) -> ChannelStatistics:
    return ChannelStatistics(
        mean=_round(np.mean(channel)),
        std_dev=_round(np.std(channel)),
    )


def analyze_image_bytes(
    data: bytes,
    *,
    filename: str | None,
    declared_content_type: str | None,
) -> ImageAnalysisResponse:
    if not data:
        raise ImageAnalysisError("The uploaded file is empty.")

    detected_format = _verify_image(data)
    rgb_image, original_mode, exif_metadata, analysis_warnings = _prepare_rgb_image(
        data,
        detected_format,
    )

    expected_content_types = FORMAT_CONTENT_TYPES[detected_format]
    if declared_content_type and declared_content_type not in expected_content_types:
        analysis_warnings.append(
            "The declared media type did not match the decoded image format; "
            "the decoded format was used."
        )

    rgb_array = np.asarray(rgb_image, dtype=np.uint8)
    gray = cv2.cvtColor(rgb_array, cv2.COLOR_RGB2GRAY)
    hsv = cv2.cvtColor(rgb_array, cv2.COLOR_RGB2HSV)

    mean_luminance, luminance_std_dev = cv2.meanStdDev(gray)
    luminance_mean = float(mean_luminance[0, 0])
    luminance_std = float(luminance_std_dev[0, 0])
    histogram = (
        cv2.calcHist([gray], [0], None, [256], [0, 256])
        .reshape(-1)
        .astype(np.int64)
        .tolist()
    )

    red = _channel_statistics(rgb_array[:, :, 0])
    green = _channel_statistics(rgb_array[:, :, 1])
    blue = _channel_statistics(rgb_array[:, :, 2])
    channel_means = {"red": red.mean, "green": green.mean, "blue": blue.mean}
    channel_mean_spread = max(channel_means.values()) - min(channel_means.values())
    dominant_mean_channel = (
        max(channel_means, key=channel_means.get) if channel_mean_spread > 0 else None
    )

    saturation = hsv[:, :, 1]
    saturation_mean = float(np.mean(saturation))
    width, height = rgb_image.size

    return ImageAnalysisResponse(
        image_info=ImageInfo(
            filename=_safe_filename(filename),
            width=width,
            height=height,
            megapixels=_round((width * height) / 1_000_000, 3),
            format=detected_format,
            color_mode=original_mode,
            file_size_bytes=len(data),
        ),
        exposure=ExposureMetrics(
            mean_luminance=_round(luminance_mean),
            luminance_std_dev=_round(luminance_std),
            shadow_pixel_ratio=_round(np.mean(gray <= SHADOW_THRESHOLD), 6),
            highlight_pixel_ratio=_round(np.mean(gray >= HIGHLIGHT_THRESHOLD), 6),
            shadow_threshold=SHADOW_THRESHOLD,
            highlight_threshold=HIGHLIGHT_THRESHOLD,
            histogram=histogram,
        ),
        contrast=ContrastMetrics(
            grayscale_std_dev=_round(luminance_std),
            normalized_rms_contrast=_round(luminance_std / 255),
        ),
        sharpness=SharpnessMetrics(
            laplacian_variance=_round(
                cv2.Laplacian(gray, cv2.CV_64F).var(),
            ),
            interpretation_note=(
                "Variance of Laplacian is a relative edge-detail reference. "
                "It is not an absolute image-quality score and depends on content and resolution."
            ),
        ),
        color=ColorMetrics(
            red=red,
            green=green,
            blue=blue,
            mean_saturation=_round(saturation_mean),
            saturation_std_dev=_round(np.std(saturation)),
            average_saturation_percent=_round((saturation_mean / 255) * 100),
            channel_mean_spread=_round(channel_mean_spread),
            dominant_mean_channel=dominant_mean_channel,
        ),
        exif=exif_metadata,
        warnings=analysis_warnings,
    )


def prepare_vision_image(data: bytes, *, max_edge: int = VISION_IMAGE_MAX_EDGE) -> bytes:
    """Create an orientation-corrected, bounded JPEG copy for inline model input."""
    if not data:
        raise ImageAnalysisError("The uploaded file is empty.")

    detected_format = _verify_image(data)
    rgb_image, _, _, _ = _prepare_rgb_image(data, detected_format)
    try:
        prepared = rgb_image.copy()
        prepared.thumbnail((max_edge, max_edge), Image.Resampling.LANCZOS)
        output = BytesIO()
        prepared.save(
            output,
            format="JPEG",
            quality=90,
            optimize=True,
            progressive=True,
        )
        return output.getvalue()
    finally:
        rgb_image.close()

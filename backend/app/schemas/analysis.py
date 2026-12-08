from typing import Literal

from pydantic import BaseModel, Field


class ImageInfo(BaseModel):
    filename: str
    width: int = Field(gt=0)
    height: int = Field(gt=0)
    megapixels: float = Field(ge=0)
    format: Literal["JPEG", "PNG", "WEBP"]
    color_mode: str
    file_size_bytes: int = Field(gt=0)


class ExposureMetrics(BaseModel):
    mean_luminance: float = Field(ge=0, le=255)
    luminance_std_dev: float = Field(ge=0)
    shadow_pixel_ratio: float = Field(ge=0, le=1)
    highlight_pixel_ratio: float = Field(ge=0, le=1)
    shadow_threshold: int = 30
    highlight_threshold: int = 225
    histogram: list[int] = Field(min_length=256, max_length=256)


class ContrastMetrics(BaseModel):
    grayscale_std_dev: float = Field(ge=0)
    normalized_rms_contrast: float = Field(ge=0, le=1)


class SharpnessMetrics(BaseModel):
    laplacian_variance: float = Field(ge=0)
    method: Literal["variance_of_laplacian"] = "variance_of_laplacian"
    interpretation_note: str


class ChannelStatistics(BaseModel):
    mean: float = Field(ge=0, le=255)
    std_dev: float = Field(ge=0)


class ColorMetrics(BaseModel):
    red: ChannelStatistics
    green: ChannelStatistics
    blue: ChannelStatistics
    mean_saturation: float = Field(ge=0, le=255)
    saturation_std_dev: float = Field(ge=0)
    average_saturation_percent: float = Field(ge=0, le=100)
    channel_mean_spread: float = Field(ge=0, le=255)
    dominant_mean_channel: Literal["red", "green", "blue"] | None


class ExifMetadata(BaseModel):
    status: Literal["available", "unavailable"]
    camera_make: str | None = None
    camera_model: str | None = None
    lens_model: str | None = None
    focal_length_mm: float | None = Field(default=None, ge=0)
    aperture_f_number: float | None = Field(default=None, ge=0)
    exposure_time_seconds: float | None = Field(default=None, ge=0)
    shutter_speed: str | None = None
    iso: int | None = Field(default=None, ge=0)
    captured_at: str | None = None


class ImageAnalysisResponse(BaseModel):
    image_info: ImageInfo
    exposure: ExposureMetrics
    contrast: ContrastMetrics
    sharpness: SharpnessMetrics
    color: ColorMetrics
    exif: ExifMetadata
    warnings: list[str]

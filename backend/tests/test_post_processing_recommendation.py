from __future__ import annotations

import pytest
from pydantic import ValidationError

from app.schemas.recommendations import PostProcessingRecommendation
from app.services.image_analysis import analyze_image_bytes
from app.services.post_processing_recommendation import (
    PARAMETER_DEFINITIONS,
    create_post_processing_recommendation,
)
from tests.image_factory import make_camera_exif, make_image_bytes


def analyze_test_image(
    *,
    color: tuple[int, int, int] = (96, 128, 160),
    exif=None,
):
    data = make_image_bytes("JPEG", color=color, exif=exif)
    return analyze_image_bytes(
        data,
        filename="photo.jpg",
        declared_content_type="image/jpeg",
    )


def by_id(recommendation: PostProcessingRecommendation):
    return {
        parameter.parameter_id: parameter
        for parameter in recommendation.parameters
    }


def test_recommendation_contains_complete_valid_parameter_schema() -> None:
    recommendation = create_post_processing_recommendation(analyze_test_image())

    assert recommendation.recommendation_source == "rule_based"
    assert recommendation.provider == "PhotoMind Rule Engine"
    assert len(recommendation.parameters) == 15
    assert {parameter.parameter_id for parameter in recommendation.parameters} == {
        definition.parameter_id for definition in PARAMETER_DEFINITIONS
    }
    assert len(recommendation.adjustment_groups) == 4
    for parameter in recommendation.parameters:
        assert parameter.minimum_value <= parameter.recommended_value <= parameter.maximum_value
        assert parameter.minimum_value <= parameter.current_value <= parameter.maximum_value
        assert parameter.current_value == parameter.original_value == 0


def test_parameter_schema_rejects_out_of_range_recommendation() -> None:
    payload = create_post_processing_recommendation(analyze_test_image()).model_dump()
    exposure = next(
        parameter
        for parameter in payload["parameters"]
        if parameter["parameter_id"] == "exposure"
    )
    exposure["recommended_value"] = 6
    exposure["adjustment_direction"] = "increase"
    exposure["priority"] = "low"

    with pytest.raises(ValidationError, match="recommended_value is outside"):
        PostProcessingRecommendation.model_validate(payload)


def test_dark_image_uses_tonal_distribution_without_changing_exposure() -> None:
    recommendation = create_post_processing_recommendation(
        analyze_test_image(color=(10, 10, 10))
    )
    parameters = by_id(recommendation)

    assert parameters["exposure"].recommended_value == 0
    assert parameters["exposure"].adjustment_direction == "none"
    assert "luminance statistics alone" in parameters["exposure"].adjustment_reason
    assert parameters["shadows"].recommended_value == 20
    assert parameters["shadows"].adjustment_direction == "increase"
    assert parameters["contrast"].recommended_value == 8


def test_missing_exif_does_not_invent_noise_reduction() -> None:
    recommendation = create_post_processing_recommendation(analyze_test_image())
    noise_reduction = by_id(recommendation)["noise_reduction"]

    assert noise_reduction.recommended_value == 0
    assert noise_reduction.adjustment_direction == "none"
    assert any("EXIF is unavailable" in warning for warning in recommendation.warnings)


def test_high_iso_exif_produces_restrained_noise_starting_point() -> None:
    recommendation = create_post_processing_recommendation(
        analyze_test_image(exif=make_camera_exif(iso=3200))
    )
    parameters = by_id(recommendation)

    assert parameters["noise_reduction"].recommended_value == 15
    assert parameters["noise_reduction"].confidence == pytest.approx(0.66)
    assert parameters["sharpening"].recommended_value == 0
    assert "relative edge-detail" in parameters["sharpening"].adjustment_reason


def test_temperature_is_relative_and_remains_neutral_without_visual_context() -> None:
    recommendation = create_post_processing_recommendation(analyze_test_image())
    temperature = by_id(recommendation)["temperature_shift"]

    assert temperature.minimum_value == -100
    assert temperature.maximum_value == 100
    assert temperature.unit == "relative_scale"
    assert temperature.recommended_value == 0
    assert "not Kelvin" in temperature.value_note

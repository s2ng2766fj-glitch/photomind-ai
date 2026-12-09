from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime
from uuid import uuid4

from app.schemas.ai_analysis import AIPhotographyAnalysis
from app.schemas.analysis import ImageAnalysisResponse
from app.schemas.recommendations import (
    AdjustmentDirection,
    AdjustmentGroup,
    AdjustmentGroupId,
    AdjustmentPriority,
    LightroomParameterId,
    LightroomParameterRecommendation,
    ParameterUnit,
    PostProcessingRecommendation,
)


@dataclass(frozen=True)
class ParameterDefinition:
    parameter_id: LightroomParameterId
    name: str
    xmp_field: str
    minimum: float
    maximum: float
    step: float
    unit: ParameterUnit
    value_note: str


PARAMETER_DEFINITIONS: tuple[ParameterDefinition, ...] = (
    ParameterDefinition("exposure", "Exposure", "Exposure2012", -5, 5, 0.05, "ev", "Relative exposure compensation in EV."),
    ParameterDefinition("contrast", "Contrast", "Contrast2012", -100, 100, 1, "relative_scale", "Lightroom relative slider scale."),
    ParameterDefinition("highlights", "Highlights", "Highlights2012", -100, 100, 1, "relative_scale", "Lightroom relative slider scale."),
    ParameterDefinition("shadows", "Shadows", "Shadows2012", -100, 100, 1, "relative_scale", "Lightroom relative slider scale."),
    ParameterDefinition("whites", "Whites", "Whites2012", -100, 100, 1, "relative_scale", "Lightroom relative slider scale."),
    ParameterDefinition("blacks", "Blacks", "Blacks2012", -100, 100, 1, "relative_scale", "Lightroom relative slider scale."),
    ParameterDefinition(
        "temperature_shift",
        "Temperature",
        "Temperature",
        -100,
        100,
        1,
        "relative_scale",
        "Relative rendered-image white-balance shift; this is not Kelvin. Raw-file Kelvin values require a different representation.",
    ),
    ParameterDefinition("tint", "Tint", "Tint", -100, 100, 1, "relative_scale", "Relative green-to-magenta correction; not an absolute color measurement."),
    ParameterDefinition("vibrance", "Vibrance", "Vibrance", -100, 100, 1, "relative_scale", "Lightroom relative slider scale."),
    ParameterDefinition("saturation", "Saturation", "Saturation", -100, 100, 1, "relative_scale", "Lightroom relative slider scale."),
    ParameterDefinition("texture", "Texture", "Texture", -100, 100, 1, "relative_scale", "Lightroom relative slider scale."),
    ParameterDefinition("clarity", "Clarity", "Clarity2012", -100, 100, 1, "relative_scale", "Lightroom relative slider scale."),
    ParameterDefinition("dehaze", "Dehaze", "Dehaze", -100, 100, 1, "relative_scale", "Lightroom relative slider scale."),
    ParameterDefinition("sharpening", "Sharpening", "Sharpness", 0, 150, 1, "amount", "Lightroom sharpening amount."),
    ParameterDefinition("noise_reduction", "Noise Reduction", "LuminanceSmoothing", 0, 100, 1, "amount", "Lightroom luminance noise-reduction amount."),
)

PARAMETER_GROUPS: tuple[
    tuple[AdjustmentGroupId, str, tuple[LightroomParameterId, ...]], ...
] = (
    ("basic", "Basic", ("exposure", "contrast", "highlights", "shadows", "whites", "blacks")),
    ("color", "Color", ("temperature_shift", "tint", "vibrance", "saturation")),
    ("presence", "Presence", ("texture", "clarity", "dehaze")),
    ("detail", "Detail", ("sharpening", "noise_reduction")),
)

PRIORITY_RANK: dict[AdjustmentPriority, int] = {
    "none": 0,
    "low": 1,
    "medium": 2,
    "high": 3,
}


@dataclass(frozen=True)
class RuleDecision:
    value: float
    reason: str
    confidence: float
    priority: AdjustmentPriority


def _unchanged(reason: str, confidence: float = 0.9) -> RuleDecision:
    return RuleDecision(0, reason, confidence, "none")


def _build_rule_decisions(metrics: ImageAnalysisResponse) -> dict[LightroomParameterId, RuleDecision]:
    exposure = metrics.exposure
    color = metrics.color
    exif = metrics.exif

    decisions: dict[LightroomParameterId, RuleDecision] = {
        "exposure": _unchanged(
            "No exposure shift is proposed: global luminance statistics alone cannot determine photographic exposure intent."
        ),
        "contrast": _unchanged("The measured luminance spread does not justify changing global contrast."),
        "highlights": _unchanged("The bright-end pixel ratio does not justify highlight recovery."),
        "shadows": _unchanged("The dark-end pixel ratio does not justify opening shadows."),
        "whites": _unchanged("White-point placement requires visual inspection of important bright detail."),
        "blacks": _unchanged("Black-point placement requires visual inspection of intentional deep tones."),
        "temperature_shift": _unchanged(
            "No neutral reference or semantic color context is available, so white-balance temperature remains unchanged."
        ),
        "tint": _unchanged(
            "RGB channel means cannot reliably identify a green-magenta cast without a neutral reference."
        ),
        "vibrance": _unchanged("The measured saturation distribution is within a moderate range."),
        "saturation": _unchanged("Global saturation remains neutral to avoid changing intentional color rendering."),
        "texture": _unchanged("Texture requires subject-aware local detail analysis that is unavailable offline."),
        "clarity": _unchanged("Clarity requires subject-aware midtone structure analysis that is unavailable offline."),
        "dehaze": _unchanged("Dehaze requires visual evidence of atmospheric haze or veiling glare."),
        "sharpening": _unchanged(
            "Laplacian variance is only a relative edge-detail reference and cannot determine an absolute sharpening amount."
        ),
        "noise_reduction": _unchanged(
            "No reliable noise adjustment can be derived without usable ISO metadata and visual noise inspection."
        ),
    }

    if exposure.highlight_pixel_ratio >= 0.08:
        decisions["highlights"] = RuleDecision(
            -20,
            "A substantial share of pixels is near the bright threshold; a modest highlight reduction can help inspect recoverable bright detail without labeling the image overexposed.",
            0.76,
            "high",
        )
    elif exposure.highlight_pixel_ratio >= 0.02:
        decisions["highlights"] = RuleDecision(
            -10,
            "The bright-end pixel ratio is elevated; a small highlight reduction is a conservative starting point.",
            0.64,
            "medium",
        )

    if exposure.shadow_pixel_ratio >= 0.30:
        decisions["shadows"] = RuleDecision(
            20,
            "A large share of pixels falls near the shadow threshold; gently opening shadows can reveal whether useful detail is present.",
            0.72,
            "high",
        )
    elif exposure.shadow_pixel_ratio >= 0.12:
        decisions["shadows"] = RuleDecision(
            10,
            "The dark-end pixel ratio is elevated; a restrained shadow lift is suggested for review.",
            0.62,
            "medium",
        )

    if metrics.contrast.normalized_rms_contrast < 0.10:
        decisions["contrast"] = RuleDecision(
            8,
            "The global luminance spread is narrow; a small contrast increase may improve separation while preserving flexibility.",
            0.6,
            "low",
        )
    elif metrics.contrast.normalized_rms_contrast > 0.30:
        decisions["contrast"] = RuleDecision(
            -6,
            "The global luminance spread is broad; a slight contrast reduction is a conservative editing start.",
            0.58,
            "low",
        )

    if color.average_saturation_percent < 12:
        decisions["vibrance"] = RuleDecision(
            8,
            "Average HSV saturation is low; a small vibrance increase is suggested without assuming the muted palette is accidental.",
            0.54,
            "low",
        )
    elif color.average_saturation_percent > 72:
        decisions["vibrance"] = RuleDecision(
            -8,
            "Average HSV saturation is high; a small vibrance reduction may protect color separation.",
            0.56,
            "low",
        )

    if exif.iso is not None:
        if exif.iso >= 3200:
            decisions["noise_reduction"] = RuleDecision(
                15,
                "EXIF reports a high ISO value, so a restrained luminance noise-reduction starting point is suggested; inspect fine detail before applying.",
                0.66,
                "medium",
            )
        elif exif.iso >= 1600:
            decisions["noise_reduction"] = RuleDecision(
                10,
                "EXIF reports an elevated ISO value; modest luminance noise reduction may be useful after visual inspection.",
                0.6,
                "low",
            )
        elif exif.iso >= 800:
            decisions["noise_reduction"] = RuleDecision(
                5,
                "EXIF reports a moderately elevated ISO value; only a minimal noise-reduction starting point is suggested.",
                0.52,
                "low",
            )

    return decisions


def _direction(value: float) -> AdjustmentDirection:
    if value > 0:
        return "increase"
    if value < 0:
        return "decrease"
    return "none"


def create_post_processing_recommendation(
    metrics: ImageAnalysisResponse,
    *,
    ai_analysis: AIPhotographyAnalysis | None = None,
) -> PostProcessingRecommendation:
    """Create conservative offline recommendations without invoking an AI provider."""
    decisions = _build_rule_decisions(metrics)
    parameters = [
        LightroomParameterRecommendation(
            parameter_id=definition.parameter_id,
            parameter_name=definition.name,
            xmp_field=definition.xmp_field,
            recommended_value=decisions[definition.parameter_id].value,
            default_value=0,
            original_value=0,
            current_value=0,
            minimum_value=definition.minimum,
            maximum_value=definition.maximum,
            step=definition.step,
            unit=definition.unit,
            value_note=definition.value_note,
            adjustment_reason=decisions[definition.parameter_id].reason,
            confidence=decisions[definition.parameter_id].confidence,
            adjustment_direction=_direction(decisions[definition.parameter_id].value),
            priority=decisions[definition.parameter_id].priority,
        )
        for definition in PARAMETER_DEFINITIONS
    ]

    parameter_map = {parameter.parameter_id: parameter for parameter in parameters}
    groups: list[AdjustmentGroup] = []
    for group_id, group_name, parameter_ids in PARAMETER_GROUPS:
        changed_parameters = [
            parameter_map[parameter_id]
            for parameter_id in parameter_ids
            if parameter_map[parameter_id].adjustment_direction != "none"
        ]
        priority = max(
            (parameter.priority for parameter in changed_parameters),
            key=PRIORITY_RANK.__getitem__,
            default="none",
        )
        summary = (
            f"{len(changed_parameters)} conservative rule-based adjustment(s) suggested."
            if changed_parameters
            else "Objective metrics do not justify an automatic adjustment in this group."
        )
        groups.append(
            AdjustmentGroup(
                group_id=group_id,
                group_name=group_name,
                parameter_ids=list(parameter_ids),
                priority=priority,
                summary=summary,
            )
        )

    adjusted = [
        parameter.parameter_name
        for parameter in parameters
        if parameter.adjustment_direction != "none"
    ]
    strategy = (
        "Start with restrained adjustments to "
        + ", ".join(adjusted)
        + "; compare against the neutral baseline and keep changes only when they support the photograph."
        if adjusted
        else "Keep the neutral baseline. The available objective data does not support automatic global adjustments."
    )

    warnings = [
        "These are rule-based starting points from objective image metrics, not AI visual recommendations.",
        "No image rendering is performed; slider values do not change the preview in this phase.",
        "Temperature is a relative rendered-image shift from -100 to 100, not an absolute Kelvin value.",
        "Sharpness and noise reduction require visual inspection at the intended output size.",
    ]
    if metrics.exif.status == "unavailable":
        warnings.append(
            "Photographic EXIF is unavailable, so no camera or capture-setting assumptions were used."
        )
    if ai_analysis is not None:
        warnings.append(
            "Visual-analysis context was supplied but is intentionally not fused while live Gemini integration is disabled."
        )

    return PostProcessingRecommendation(
        recommendation_id=f"rec_{uuid4().hex}",
        recommendation_source="rule_based",
        overall_strategy=strategy,
        parameters=parameters,
        adjustment_groups=groups,
        warnings=warnings,
        created_at=datetime.now(UTC),
    )

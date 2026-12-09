from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, model_validator

LightroomParameterId = Literal[
    "exposure",
    "contrast",
    "highlights",
    "shadows",
    "whites",
    "blacks",
    "temperature_shift",
    "tint",
    "vibrance",
    "saturation",
    "texture",
    "clarity",
    "dehaze",
    "sharpening",
    "noise_reduction",
]
RecommendationSource = Literal["rule_based", "gemini", "manual"]
AdjustmentDirection = Literal["increase", "decrease", "none"]
AdjustmentPriority = Literal["high", "medium", "low", "none"]
ParameterUnit = Literal["ev", "relative_scale", "amount"]
AdjustmentGroupId = Literal["basic", "color", "presence", "detail"]


class LightroomParameterRecommendation(BaseModel):
    parameter_id: LightroomParameterId
    parameter_name: str
    xmp_field: str
    recommended_value: float
    default_value: float
    original_value: float
    current_value: float
    minimum_value: float
    maximum_value: float
    step: float = Field(gt=0)
    unit: ParameterUnit
    value_note: str
    adjustment_reason: str
    confidence: float = Field(ge=0, le=1)
    adjustment_direction: AdjustmentDirection
    priority: AdjustmentPriority

    @model_validator(mode="after")
    def validate_parameter_values(self) -> "LightroomParameterRecommendation":
        if self.minimum_value >= self.maximum_value:
            raise ValueError("minimum_value must be lower than maximum_value")
        for field_name in ("default_value", "original_value", "current_value"):
            value = getattr(self, field_name)
            if not self.minimum_value <= value <= self.maximum_value:
                raise ValueError(f"{field_name} is outside the parameter range")
        if not self.minimum_value <= self.recommended_value <= self.maximum_value:
            raise ValueError("recommended_value is outside the parameter range")

        expected_direction: AdjustmentDirection
        if self.recommended_value > self.original_value:
            expected_direction = "increase"
        elif self.recommended_value < self.original_value:
            expected_direction = "decrease"
        else:
            expected_direction = "none"
        if self.adjustment_direction != expected_direction:
            raise ValueError("adjustment_direction does not match the recommended value")
        if expected_direction == "none" and self.priority != "none":
            raise ValueError("unchanged parameters must use priority 'none'")
        return self


class AdjustmentGroup(BaseModel):
    group_id: AdjustmentGroupId
    group_name: str
    parameter_ids: list[LightroomParameterId] = Field(min_length=1)
    priority: AdjustmentPriority
    summary: str


class PostProcessingRecommendation(BaseModel):
    recommendation_id: str = Field(pattern=r"^rec_[0-9a-f]{32}$")
    provider: Literal["PhotoMind Rule Engine"] = "PhotoMind Rule Engine"
    recommendation_source: RecommendationSource
    overall_strategy: str
    parameters: list[LightroomParameterRecommendation] = Field(
        min_length=15,
        max_length=15,
    )
    adjustment_groups: list[AdjustmentGroup] = Field(min_length=4, max_length=4)
    warnings: list[str]
    created_at: datetime

    @model_validator(mode="after")
    def validate_parameter_set(self) -> "PostProcessingRecommendation":
        parameter_ids = [parameter.parameter_id for parameter in self.parameters]
        if len(set(parameter_ids)) != len(parameter_ids):
            raise ValueError("parameter IDs must be unique")

        grouped_ids = [
            parameter_id
            for group in self.adjustment_groups
            for parameter_id in group.parameter_ids
        ]
        if set(grouped_ids) != set(parameter_ids):
            raise ValueError("adjustment groups must cover every parameter exactly")
        if len(grouped_ids) != len(set(grouped_ids)):
            raise ValueError("a parameter cannot appear in multiple adjustment groups")
        return self

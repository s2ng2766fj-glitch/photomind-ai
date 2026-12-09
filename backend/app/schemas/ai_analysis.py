from typing import Literal

from pydantic import BaseModel, Field, ValidationInfo, field_validator

from app.schemas.analysis import ImageAnalysisResponse


class _AnalysisFields(BaseModel):
    @field_validator("*", mode="after")
    @classmethod
    def normalize_text(cls, value: object, info: ValidationInfo) -> object:
        if isinstance(value, str):
            value = value.strip()
            if not value:
                if info.field_name == "uncertainty_note":
                    return None
                raise ValueError("Analysis text must not be empty")
        if isinstance(value, list):
            value = [item.strip() if isinstance(item, str) else item for item in value]
            if any(isinstance(item, str) and not item for item in value):
                raise ValueError("Analysis list text must not be empty")
        return value


class ImprovementSuggestion(_AnalysisFields):
    problem: str = Field(description="照片中可具体定位的问题；若没有明显问题应如实说明")
    recommendation: str = Field(description="摄影师可以实际执行的调整建议")
    reason: str = Field(description="该建议与当前照片内容之间的具体因果依据")


class SceneAnalysis(_AnalysisFields):
    category: str = Field(description="照片类型或场景类别；不确定时明确标注")
    description: str = Field(description="主体、环境及两者关系的具体中文描述")
    main_subjects: list[str] = Field(description="画面中实际可见的主要主体")
    uncertainty_note: str | None = Field(
        default=None,
        description="对无法可靠识别的内容说明不确定性；无则为 null",
    )


class CompositionAnalysis(_AnalysisFields):
    summary: str
    strengths: list[str] = Field(default_factory=list)
    issues: list[str] = Field(default_factory=list)
    suggestions: list[ImprovementSuggestion] = Field(default_factory=list)


class LightingAnalysis(_AnalysisFields):
    summary: str
    observations: list[str] = Field(default_factory=list)
    suggestions: list[ImprovementSuggestion] = Field(default_factory=list)


class AIColorAnalysis(_AnalysisFields):
    summary: str
    dominant_colors: list[str]
    color_temperature: str
    observations: list[str] = Field(default_factory=list)


class PhotographyStyleAnalysis(_AnalysisFields):
    style: str
    characteristics: list[str] = Field(default_factory=list)
    possible_intent: str = Field(
        description="以推测性措辞描述可能的创作意图，不得当作事实"
    )


class OverallReview(_AnalysisFields):
    title: str
    summary: str
    strengths: list[str] = Field(default_factory=list)
    weaknesses: list[str] = Field(default_factory=list)
    final_advice: list[ImprovementSuggestion] = Field(default_factory=list)


class AIPhotographyAnalysis(BaseModel):
    scene: SceneAnalysis
    composition: CompositionAnalysis
    lighting: LightingAnalysis
    color_analysis: AIColorAnalysis
    photography_style: PhotographyStyleAnalysis
    overall_review: OverallReview


class AIImageAnalysisResponse(ImageAnalysisResponse):
    ai_analysis: AIPhotographyAnalysis
    model: str
    analysis_status: Literal["complete"] = "complete"
    elapsed_ms: int = Field(ge=0)

from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.analysis import ImageAnalysisResponse


class ImprovementSuggestion(BaseModel):
    problem: str = Field(description="照片中可具体定位的问题；若没有明显问题应如实说明")
    recommendation: str = Field(description="摄影师可以实际执行的调整建议")
    reason: str = Field(description="该建议与当前照片内容之间的具体因果依据")


class SceneAnalysis(BaseModel):
    category: str = Field(description="照片类型或场景类别；不确定时明确标注")
    description: str = Field(description="主体、环境及两者关系的具体中文描述")
    main_subjects: list[str] = Field(description="画面中实际可见的主要主体")
    uncertainty_note: str | None = Field(
        default=None,
        description="对无法可靠识别的内容说明不确定性；无则为 null",
    )


class CompositionAnalysis(BaseModel):
    summary: str
    strengths: list[str]
    issues: list[str]
    suggestions: list[ImprovementSuggestion]


class LightingAnalysis(BaseModel):
    summary: str
    observations: list[str]
    suggestions: list[ImprovementSuggestion]


class AIColorAnalysis(BaseModel):
    summary: str
    dominant_colors: list[str]
    color_temperature: str
    observations: list[str]


class PhotographyStyleAnalysis(BaseModel):
    style: str
    characteristics: list[str]
    possible_intent: str = Field(
        description="以推测性措辞描述可能的创作意图，不得当作事实"
    )


class OverallReview(BaseModel):
    title: str
    summary: str
    strengths: list[str]
    weaknesses: list[str]
    final_advice: list[ImprovementSuggestion]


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

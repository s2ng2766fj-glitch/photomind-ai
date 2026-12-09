export type LightroomParameterId =
  | 'exposure'
  | 'contrast'
  | 'highlights'
  | 'shadows'
  | 'whites'
  | 'blacks'
  | 'temperature_shift'
  | 'tint'
  | 'vibrance'
  | 'saturation'
  | 'texture'
  | 'clarity'
  | 'dehaze'
  | 'sharpening'
  | 'noise_reduction'

export type RecommendationSource = 'rule_based' | 'gemini' | 'manual'
export type AdjustmentDirection = 'increase' | 'decrease' | 'none'
export type AdjustmentPriority = 'high' | 'medium' | 'low' | 'none'
export type ParameterUnit = 'ev' | 'relative_scale' | 'amount'

export interface LightroomParameterRecommendation {
  parameter_id: LightroomParameterId
  parameter_name: string
  xmp_field: string
  recommended_value: number
  default_value: number
  original_value: number
  current_value: number
  minimum_value: number
  maximum_value: number
  step: number
  unit: ParameterUnit
  value_note: string
  adjustment_reason: string
  confidence: number
  adjustment_direction: AdjustmentDirection
  priority: AdjustmentPriority
}

export interface AdjustmentGroup {
  group_id: 'basic' | 'color' | 'presence' | 'detail'
  group_name: string
  parameter_ids: LightroomParameterId[]
  priority: AdjustmentPriority
  summary: string
}

export interface PostProcessingRecommendation {
  recommendation_id: string
  provider: 'PhotoMind Rule Engine'
  recommendation_source: RecommendationSource
  overall_strategy: string
  parameters: LightroomParameterRecommendation[]
  adjustment_groups: AdjustmentGroup[]
  warnings: string[]
  created_at: string
}

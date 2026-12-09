export interface ImageInfo {
  filename: string
  width: number
  height: number
  megapixels: number
  format: 'JPEG' | 'PNG' | 'WEBP'
  color_mode: string
  file_size_bytes: number
}

export interface ExposureMetrics {
  mean_luminance: number
  luminance_std_dev: number
  shadow_pixel_ratio: number
  highlight_pixel_ratio: number
  shadow_threshold: number
  highlight_threshold: number
  histogram: number[]
}

export interface ContrastMetrics {
  grayscale_std_dev: number
  normalized_rms_contrast: number
}

export interface SharpnessMetrics {
  laplacian_variance: number
  method: 'variance_of_laplacian'
  interpretation_note: string
}

export interface ChannelStatistics {
  mean: number
  std_dev: number
}

export interface ColorMetrics {
  red: ChannelStatistics
  green: ChannelStatistics
  blue: ChannelStatistics
  mean_saturation: number
  saturation_std_dev: number
  average_saturation_percent: number
  channel_mean_spread: number
  dominant_mean_channel: 'red' | 'green' | 'blue' | null
}

export interface ExifMetadata {
  status: 'available' | 'unavailable'
  camera_make: string | null
  camera_model: string | null
  lens_model: string | null
  focal_length_mm: number | null
  aperture_f_number: number | null
  exposure_time_seconds: number | null
  shutter_speed: string | null
  iso: number | null
  captured_at: string | null
}

export interface ImageAnalysisResponse {
  image_info: ImageInfo
  exposure: ExposureMetrics
  contrast: ContrastMetrics
  sharpness: SharpnessMetrics
  color: ColorMetrics
  exif: ExifMetadata
  warnings: string[]
}

export interface ImprovementSuggestion {
  problem: string
  recommendation: string
  reason: string
}

export interface AIPhotographyAnalysis {
  scene: {
    category: string
    description: string
    main_subjects: string[]
    uncertainty_note: string | null
  }
  composition: {
    summary: string
    strengths: string[]
    issues: string[]
    suggestions: ImprovementSuggestion[]
  }
  lighting: {
    summary: string
    observations: string[]
    suggestions: ImprovementSuggestion[]
  }
  color_analysis: {
    summary: string
    dominant_colors: string[]
    color_temperature: string
    observations: string[]
  }
  photography_style: {
    style: string
    characteristics: string[]
    possible_intent: string
  }
  overall_review: {
    title: string
    summary: string
    strengths: string[]
    weaknesses: string[]
    final_advice: ImprovementSuggestion[]
  }
}

export interface AIImageAnalysisResponse extends ImageAnalysisResponse {
  ai_analysis: AIPhotographyAnalysis
  model: string
  analysis_status: 'complete'
  elapsed_ms: number
}

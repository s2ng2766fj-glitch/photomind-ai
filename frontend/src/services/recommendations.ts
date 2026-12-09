import { apiRequest } from './api'
import type { PostProcessingRecommendation } from '../types/recommendations'

export function getPostProcessingRecommendation(
  file: File,
  signal?: AbortSignal,
): Promise<PostProcessingRecommendation> {
  const formData = new FormData()
  formData.append('file', file, file.name)

  return apiRequest<PostProcessingRecommendation>('/analysis/recommendations', {
    method: 'POST',
    body: formData,
    signal,
  })
}

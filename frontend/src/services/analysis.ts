import { apiRequest } from './api'
import type { ImageAnalysisResponse } from '../types/analysis'

export function analyzePhoto(
  file: File,
  signal?: AbortSignal,
): Promise<ImageAnalysisResponse> {
  const formData = new FormData()
  formData.append('file', file, file.name)

  return apiRequest<ImageAnalysisResponse>('/analysis', {
    method: 'POST',
    body: formData,
    signal,
  })
}

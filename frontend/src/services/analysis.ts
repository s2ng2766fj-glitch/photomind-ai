import { apiRequest } from './api'
import type { AIImageAnalysisResponse } from '../types/analysis'

export function analyzePhoto(
  file: File,
  signal?: AbortSignal,
): Promise<AIImageAnalysisResponse> {
  const formData = new FormData()
  formData.append('file', file, file.name)

  return apiRequest<AIImageAnalysisResponse>('/analysis/ai', {
    method: 'POST',
    body: formData,
    signal,
  })
}

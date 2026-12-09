import { apiRequest } from './api'
import type { AIImageAnalysisResponse, ImageAnalysisResponse } from '../types/analysis'

export function analyzePhoto(
  file: File,
  signal?: AbortSignal,
): Promise<ImageAnalysisResponse | AIImageAnalysisResponse> {
  const formData = new FormData()
  formData.append('file', file, file.name)

  const useAI = import.meta.env.VITE_ENABLE_AI_ANALYSIS === 'true'
  return apiRequest<ImageAnalysisResponse | AIImageAnalysisResponse>(useAI ? '/analysis/ai' : '/analysis', {
    method: 'POST',
    body: formData,
    signal,
  })
}

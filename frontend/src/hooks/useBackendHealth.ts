import { useEffect, useState } from 'react'
import { apiRequest, ApiRequestError } from '../services/api'
import type { BackendHealthState, HealthResponse } from '../types/health'

const initialState: BackendHealthState = {
  status: 'checking',
  health: null,
  error: null,
}

export function useBackendHealth(): BackendHealthState {
  const [state, setState] = useState<BackendHealthState>(initialState)

  useEffect(() => {
    const controller = new AbortController()

    async function checkHealth() {
      try {
        const health = await apiRequest<HealthResponse>('/health', {
          signal: controller.signal,
        })
        setState({ status: 'connected', health, error: null })
      } catch (error: unknown) {
        if (controller.signal.aborted) {
          return
        }

        const message =
          error instanceof ApiRequestError
            ? error.message
            : 'Backend connection failed'
        setState({ status: 'unavailable', health: null, error: message })
      }
    }

    void checkHealth()

    return () => controller.abort()
  }, [])

  return state
}


const API_BASE_PATH = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')

interface ErrorPayload {
  error?: {
    message?: string
  }
  detail?: string
}

export class ApiRequestError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiRequestError'
    this.status = status
  }
}

function getErrorMessage(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') {
    return fallback
  }

  const candidate = payload as ErrorPayload
  return candidate.error?.message ?? candidate.detail ?? fallback
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  const response = await fetch(`${API_BASE_PATH}${normalizedPath}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      ...options.headers,
    },
  })

  if (!response.ok) {
    let payload: unknown

    try {
      payload = await response.json()
    } catch {
      payload = null
    }

    throw new ApiRequestError(
      getErrorMessage(payload, `Request failed with status ${response.status}`),
      response.status,
    )
  }

  return (await response.json()) as T
}


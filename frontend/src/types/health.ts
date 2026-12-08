export interface HealthResponse {
  status: 'ok'
  service: string
  version: string
}

export type BackendConnectionStatus =
  | 'checking'
  | 'connected'
  | 'unavailable'

export interface BackendHealthState {
  status: BackendConnectionStatus
  health: HealthResponse | null
  error: string | null
}


import { useOutletContext } from 'react-router-dom'
import type { BackendHealthState } from '../types/health'

export interface WorkspaceContext {
  backendHealth: BackendHealthState
}

export function useWorkspaceContext(): WorkspaceContext {
  return useOutletContext<WorkspaceContext>()
}

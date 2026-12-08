import type { BackendConnectionStatus } from '../types/health'

interface StatusIndicatorProps {
  status: BackendConnectionStatus
  label: string
  compact?: boolean
}

const statusStyles: Record<BackendConnectionStatus, string> = {
  checking: 'bg-amber-300 animate-pulse',
  connected: 'bg-emerald-400',
  unavailable: 'bg-rose-400',
}

export function StatusIndicator({
  status,
  label,
  compact = false,
}: StatusIndicatorProps) {
  return (
    <span
      className={`inline-flex items-center gap-2 ${compact ? 'text-xs' : 'text-sm'}`}
      aria-live="polite"
    >
      <span
        className={`${compact ? 'h-1.5 w-1.5' : 'h-2 w-2'} rounded-full ${statusStyles[status]}`}
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  )
}


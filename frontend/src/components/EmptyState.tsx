import type { ReactNode } from 'react'

interface EmptyStateProps {
  icon: ReactNode
  title: string
  description: string
  action?: ReactNode
  compact?: boolean
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  compact = false,
}: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center px-6 text-center ${compact ? 'min-h-52 py-8' : 'min-h-72 py-12'}`}
    >
      <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-[#18191c] text-[#777982]">
        {icon}
      </span>
      <h3 className="mt-4 text-sm font-semibold text-[#e9e9eb]">{title}</h3>
      <p className="mt-2 max-w-sm text-sm leading-6 text-muted">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

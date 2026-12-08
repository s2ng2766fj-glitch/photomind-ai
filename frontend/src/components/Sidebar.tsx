import {
  Aperture,
  Clock3,
  LayoutDashboard,
  Settings,
  SlidersHorizontal,
  Sparkles,
  X,
  type LucideIcon,
} from 'lucide-react'
import { NavLink } from 'react-router-dom'
import type { BackendHealthState } from '../types/health'
import { StatusIndicator } from './StatusIndicator'

interface SidebarProps {
  backendHealth: BackendHealthState
  isOpen: boolean
  onClose: () => void
}

interface NavigationItem {
  label: string
  to: string
  icon: LucideIcon
  end?: boolean
}

const navigation: NavigationItem[] = [
  { label: 'Dashboard', to: '/', icon: LayoutDashboard, end: true },
  { label: 'Photo Analysis', to: '/analysis', icon: Sparkles },
  {
    label: 'Post-processing Studio',
    to: '/studio',
    icon: SlidersHorizontal,
  },
  { label: 'History', to: '/history', icon: Clock3 },
  { label: 'Settings', to: '/settings', icon: Settings },
]

function getConnectionLabel(health: BackendHealthState): string {
  if (health.status === 'checking') return 'Checking API'
  if (health.status === 'connected') return 'API connected'
  return 'API unavailable'
}

export function Sidebar({ backendHealth, isOpen, onClose }: SidebarProps) {
  return (
    <aside
      className={`fixed inset-y-0 left-0 z-50 flex w-[280px] flex-col border-r border-line bg-sidebar transition-transform duration-300 ease-out lg:translate-x-0 ${
        isOpen ? 'translate-x-0' : '-translate-x-full'
      }`}
      aria-label="Primary navigation"
    >
      <div className="flex h-[88px] items-center border-b border-line px-6">
        <NavLink
          to="/"
          className="flex min-w-0 items-center gap-3"
          onClick={onClose}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/35 bg-accent-soft text-accent-hover">
            <Aperture size={21} strokeWidth={1.8} />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[15px] font-semibold tracking-tight text-white">
              PhotoMind AI
            </span>
            <span className="mt-0.5 block truncate text-[10px] font-medium uppercase tracking-[0.16em] text-muted">
              Photography workspace
            </span>
          </span>
        </NavLink>

        <button
          type="button"
          className="ml-auto inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted transition hover:bg-white/[0.04] hover:text-white lg:hidden"
          aria-label="Close navigation"
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </div>

      <nav className="flex-1 px-4 py-6">
        <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#6f7179]">
          Workspace
        </p>
        <ul className="space-y-1.5">
          {navigation.map((item) => {
            const Icon = item.icon
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  onClick={onClose}
                  className={({ isActive }) =>
                    `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition duration-200 ${
                      isActive
                        ? 'bg-accent-soft text-white'
                        : 'text-muted hover:bg-white/[0.035] hover:text-[#e4e4e7]'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon
                        size={18}
                        strokeWidth={1.7}
                        className={
                          isActive
                            ? 'text-accent-hover'
                            : 'text-[#777982] transition group-hover:text-[#c5c6cb]'
                        }
                      />
                      <span>{item.label}</span>
                    </>
                  )}
                </NavLink>
              </li>
            )
          })}
        </ul>
      </nav>

      <div className="border-t border-line px-6 py-5">
        <div className="mb-3 flex items-center justify-between text-xs">
          <span className="text-[#777982]">Version</span>
          <span className="font-medium text-[#c7c8cd]">V0.1.0</span>
        </div>
        <StatusIndicator
          status={backendHealth.status}
          label={getConnectionLabel(backendHealth)}
          compact
        />
      </div>
    </aside>
  )
}

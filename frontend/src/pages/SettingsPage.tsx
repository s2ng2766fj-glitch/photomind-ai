import {
  Aperture,
  Check,
  Database,
  Info,
  Monitor,
  Server,
  ShieldCheck,
} from 'lucide-react'
import { PageHeader } from '../components/PageHeader'
import { StatusIndicator } from '../components/StatusIndicator'
import { useWorkspaceContext } from '../hooks/useWorkspaceContext'

const APP_VERSION = '0.1.0'

function getConnectionLabel(status: 'checking' | 'connected' | 'unavailable') {
  if (status === 'checking') return 'Checking backend connection…'
  if (status === 'connected') return 'Backend connection healthy'
  return 'Backend is currently unavailable'
}

export function SettingsPage() {
  const { backendHealth } = useWorkspaceContext()

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        eyebrow="Settings"
        title="Application preferences"
        description="Review workspace behavior, appearance, and the live backend connection. Sensitive API credentials are managed server-side only."
      />

      <div className="space-y-5">
        <section className="pm-panel overflow-hidden">
          <div className="flex items-center gap-3 border-b border-line px-5 py-4 sm:px-6">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent-hover">
              <Database size={17} />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-[#e9e9eb]">
                Application Settings
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                Current workspace behavior
              </p>
            </div>
          </div>
          <div className="divide-y divide-line px-5 sm:px-6">
            <div className="flex flex-col gap-2 py-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-medium text-[#dfe0e3]">
                  Photo handling
                </p>
                <p className="mt-1 text-xs leading-5 text-muted">
                  Uploaded previews remain in browser memory for the current
                  session.
                </p>
              </div>
              <span className="w-fit rounded-full border border-line px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-[#858790]">
                Local only
              </span>
            </div>
            <div className="flex flex-col gap-2 py-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-medium text-[#dfe0e3]">
                  AI analysis
                </p>
                <p className="mt-1 text-xs leading-5 text-muted">
                  Analysis requests and persistent history are not connected in
                  this phase.
                </p>
              </div>
              <span className="w-fit rounded-full border border-line px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-[#858790]">
                Integration pending
              </span>
            </div>
          </div>
        </section>

        <section className="pm-panel overflow-hidden">
          <div className="flex items-center gap-3 border-b border-line px-5 py-4 sm:px-6">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#222329] text-[#b6b7bd]">
              <Monitor size={17} />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-[#e9e9eb]">
                Appearance
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                A focused environment for photography work
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-5 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <p className="text-sm font-medium text-[#dfe0e3]">
                Professional Dark
              </p>
              <p className="mt-1 text-xs leading-5 text-muted">
                The current interface theme is optimized for image viewing.
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-accent/45 bg-accent-soft px-3 py-2 text-xs text-[#dedee7]">
              <span className="h-4 w-4 rounded-full border border-white/10 bg-[#101113]" />
              Dark
              <Check size={14} className="text-accent-hover" />
            </div>
          </div>
        </section>

        <section className="pm-panel overflow-hidden">
          <div className="flex items-center gap-3 border-b border-line px-5 py-4 sm:px-6">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#222329] text-[#b6b7bd]">
              <Server size={17} />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-[#e9e9eb]">
                API Connection Status
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                Live response from the backend health endpoint
              </p>
            </div>
          </div>
          <div className="px-5 py-5 sm:px-6">
            <div className="flex flex-col gap-4 rounded-xl border border-line bg-[#18191c] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <StatusIndicator
                  status={backendHealth.status}
                  label={getConnectionLabel(backendHealth.status)}
                />
                <p className="mt-2 text-xs text-[#777982]">
                  Endpoint: /api/health
                </p>
              </div>
              {backendHealth.health && (
                <div className="text-left text-xs sm:text-right">
                  <p className="font-medium text-[#d1d2d6]">
                    {backendHealth.health.service}
                  </p>
                  <p className="mt-1 text-[#777982]">
                    API V{backendHealth.health.version}
                  </p>
                </div>
              )}
            </div>
            <div className="mt-4 flex items-start gap-2.5 text-xs leading-5 text-muted">
              <ShieldCheck
                size={16}
                className="mt-0.5 shrink-0 text-accent-hover"
              />
              <p>
                API keys are never displayed or stored in this frontend. Future
                provider credentials must remain in backend environment
                variables.
              </p>
            </div>
          </div>
        </section>

        <section className="pm-panel overflow-hidden">
          <div className="flex items-center gap-3 border-b border-line px-5 py-4 sm:px-6">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#222329] text-[#b6b7bd]">
              <Info size={17} />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-[#e9e9eb]">
                About PhotoMind AI
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                AI Photography Analysis &amp; Post-processing Assistant
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-5 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-accent/35 bg-accent-soft text-accent-hover">
                <Aperture size={20} />
              </span>
              <div>
                <p className="text-sm font-semibold text-[#e5e5e8]">
                  PhotoMind AI
                </p>
                <p className="mt-1 text-xs text-muted">Phase 2 interface</p>
              </div>
            </div>
            <span className="text-xs font-medium text-[#8b8d95]">
              Version {APP_VERSION}
            </span>
          </div>
        </section>
      </div>
    </div>
  )
}

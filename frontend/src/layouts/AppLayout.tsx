import { Menu } from 'lucide-react'
import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import { Sidebar } from '../components/Sidebar'
import { useBackendHealth } from '../hooks/useBackendHealth'
import type { WorkspaceContext } from '../hooks/useWorkspaceContext'

export function AppLayout() {
  const [isNavigationOpen, setIsNavigationOpen] = useState(false)
  const backendHealth = useBackendHealth()
  const outletContext: WorkspaceContext = { backendHealth }

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {isNavigationOpen && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm lg:hidden"
          aria-label="Close navigation"
          onClick={() => setIsNavigationOpen(false)}
        />
      )}

      <Sidebar
        backendHealth={backendHealth}
        isOpen={isNavigationOpen}
        onClose={() => setIsNavigationOpen(false)}
      />

      <div className="min-h-screen lg:pl-[280px]">
        <header className="sticky top-0 z-30 flex h-16 items-center border-b border-line bg-canvas/95 px-4 backdrop-blur lg:hidden">
          <button
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-line text-[#d8d8dc] transition hover:bg-white/[0.04] hover:text-white"
            aria-label="Open navigation"
            onClick={() => setIsNavigationOpen(true)}
          >
            <Menu size={19} />
          </button>
          <span className="ml-3 text-sm font-semibold tracking-tight">
            PhotoMind AI
          </span>
        </header>

        <main className="px-4 py-7 sm:px-7 sm:py-9 lg:px-10 xl:px-12 xl:py-11">
          <Outlet context={outletContext} />
        </main>
      </div>
    </div>
  )
}


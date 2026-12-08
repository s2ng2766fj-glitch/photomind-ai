import { CalendarDays, Clock3, Search, X } from 'lucide-react'
import { useState } from 'react'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'

export function HistoryPage() {
  const [searchQuery, setSearchQuery] = useState('')
  const [dateFilter, setDateFilter] = useState('')
  const hasFilters = Boolean(searchQuery || dateFilter)

  const clearFilters = () => {
    setSearchQuery('')
    setDateFilter('')
  }

  return (
    <div className="mx-auto max-w-[1440px]">
      <PageHeader
        eyebrow="History"
        title="Your photography archive"
        description="Review completed analyses and return to previous editing sessions when history persistence is connected."
      />

      <section className="pm-panel overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:p-5">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search history</span>
            <Search
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#74767e]"
            />
            <input
              type="search"
              value={searchQuery}
              placeholder="Search by photo name"
              className="h-11 w-full rounded-xl border border-line bg-[#17181b] pl-10 pr-4 text-sm text-[#e7e7e9] outline-none transition placeholder:text-[#64666e] focus:border-accent/70"
              onChange={(event) => setSearchQuery(event.currentTarget.value)}
            />
          </label>

          <label className="relative sm:w-52">
            <span className="sr-only">Filter by date</span>
            <CalendarDays
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#74767e]"
            />
            <input
              type="date"
              value={dateFilter}
              className="h-11 w-full rounded-xl border border-line bg-[#17181b] pl-10 pr-3 text-sm text-[#bfc0c5] outline-none transition focus:border-accent/70"
              onChange={(event) => setDateFilter(event.currentTarget.value)}
            />
          </label>

          {hasFilters && (
            <button
              type="button"
              className="pm-button-secondary h-11"
              onClick={clearFilters}
            >
              <X size={15} />
              Clear
            </button>
          )}
        </div>

        <div className="hidden grid-cols-[88px_minmax(0,1fr)_180px_140px] border-b border-line bg-[#191a1d] px-6 py-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#74767e] md:grid">
          <span>Thumbnail</span>
          <span>Photo</span>
          <span>Date</span>
          <span>Analysis status</span>
        </div>

        <EmptyState
          icon={<Clock3 size={20} strokeWidth={1.6} />}
          title={hasFilters ? 'No history matches these filters' : 'No history yet'}
          description={
            hasFilters
              ? 'There are no saved records to search yet. Clear the filters to return to the empty archive.'
              : 'Completed photo analyses will appear here after history storage and the analysis service are connected.'
          }
          action={
            hasFilters ? (
              <button
                type="button"
                className="pm-button-secondary"
                onClick={clearFilters}
              >
                Clear filters
              </button>
            ) : undefined
          }
        />
      </section>
    </div>
  )
}

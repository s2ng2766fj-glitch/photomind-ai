import {
  ArrowUpRight,
  BarChart3,
  Clock3,
  ImagePlus,
  MessageCircleQuestion,
  SlidersHorizontal,
  Sparkles,
  Upload,
  type LucideIcon,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'

interface FeatureItem {
  title: string
  description: string
  icon: LucideIcon
  to?: string
  status?: string
}

const features: FeatureItem[] = [
  {
    title: 'Photo Analysis',
    description: 'Prepare a photo for structured visual analysis.',
    icon: Sparkles,
    to: '/analysis',
  },
  {
    title: 'Post-processing Studio',
    description: 'Explore manual Lightroom-style adjustments.',
    icon: SlidersHorizontal,
    to: '/studio',
  },
  {
    title: 'Photography Assistant',
    description: 'A guided learning space planned for a future phase.',
    icon: MessageCircleQuestion,
    status: 'Planned',
  },
]

const statistics = [
  { label: 'Photos analyzed', value: '—' },
  { label: 'Edits prepared', value: '—' },
  { label: 'XMP exports', value: '—' },
]

export function DashboardPage() {
  return (
    <div className="mx-auto max-w-[1440px]">
      <PageHeader
        eyebrow="Dashboard"
        title="Welcome to PhotoMind AI"
        description="Understand your photos. Improve your photography."
        action={
          <Link to="/analysis" className="pm-button-primary">
            <Upload size={16} />
            Upload Photo
          </Link>
        }
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(320px,0.7fr)]">
        <section className="pm-panel overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-4 sm:px-6">
            <div>
              <h2 className="text-sm font-semibold text-[#e9e9eb]">
                Recent analyses
              </h2>
              <p className="mt-1 text-xs text-muted">
                Your latest photography reviews will appear here.
              </p>
            </div>
            <Clock3 size={17} className="text-[#6f7179]" />
          </div>
          <EmptyState
            icon={<ImagePlus size={20} strokeWidth={1.6} />}
            title="No analysis history yet"
            description="Upload your first photo when you are ready. PhotoMind will never fill this space with sample or fabricated results."
            action={
              <Link to="/analysis" className="pm-button-secondary">
                Open Photo Analysis
                <ArrowUpRight size={15} />
              </Link>
            }
          />
        </section>

        <aside className="pm-panel flex flex-col">
          <div className="flex items-center justify-between border-b border-line px-5 py-4 sm:px-6">
            <div>
              <h2 className="text-sm font-semibold text-[#e9e9eb]">
                Product usage
              </h2>
              <p className="mt-1 text-xs text-muted">Real activity only</p>
            </div>
            <BarChart3 size={17} className="text-[#6f7179]" />
          </div>
          <div className="divide-y divide-line px-5 sm:px-6">
            {statistics.map((statistic) => (
              <div
                key={statistic.label}
                className="flex items-center justify-between py-5"
              >
                <span className="text-sm text-muted">{statistic.label}</span>
                <span className="text-lg font-medium text-[#d9d9dd]">
                  {statistic.value}
                </span>
              </div>
            ))}
          </div>
          <p className="mt-auto border-t border-line px-5 py-4 text-xs leading-5 text-[#777982] sm:px-6">
            Usage metrics will begin after analysis and export services are
            connected.
          </p>
        </aside>
      </div>

      <section className="mt-7 border-y border-line">
        <div className="flex items-center justify-between py-5">
          <div>
            <p className="pm-kicker">Workspace tools</p>
            <h2 className="mt-2 text-lg font-semibold text-[#e9e9eb]">
              Start with your creative intent
            </h2>
          </div>
        </div>
        <div className="divide-y divide-line border-t border-line md:grid md:grid-cols-3 md:divide-x md:divide-y-0">
          {features.map((feature) => {
            const Icon = feature.icon
            const content = (
              <>
                <div className="flex items-start justify-between gap-4">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent-hover">
                    <Icon size={19} strokeWidth={1.7} />
                  </span>
                  {feature.to ? (
                    <ArrowUpRight
                      size={16}
                      className="text-[#686a72] transition group-hover:text-accent-hover"
                    />
                  ) : (
                    <span className="rounded-full border border-line px-2 py-1 text-[10px] font-medium uppercase tracking-wider text-[#777982]">
                      {feature.status}
                    </span>
                  )}
                </div>
                <h3 className="mt-5 text-sm font-semibold text-[#e6e6e9]">
                  {feature.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-muted">
                  {feature.description}
                </p>
              </>
            )

            return feature.to ? (
              <Link
                key={feature.title}
                to={feature.to}
                className="group block px-1 py-7 transition hover:bg-white/[0.018] md:px-6"
              >
                {content}
              </Link>
            ) : (
              <div key={feature.title} className="px-1 py-7 md:px-6">
                {content}
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}

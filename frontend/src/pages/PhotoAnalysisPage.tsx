import {
  Aperture,
  Clock3,
  Focus,
  Grid3X3,
  Palette,
  ScanSearch,
  Sparkles,
  SunMedium,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { ImageUploadPanel } from '../components/ImageUploadPanel'
import { PageHeader } from '../components/PageHeader'
import { useImageUpload } from '../hooks/useImageUpload'

interface AnalysisModule {
  title: string
  description: string
  icon: LucideIcon
}

const analysisModules: AnalysisModule[] = [
  {
    title: 'Scene Recognition',
    description: 'Subject, environment, and photographic genre.',
    icon: ScanSearch,
  },
  {
    title: 'Composition Analysis',
    description: 'Framing, balance, geometry, and visual hierarchy.',
    icon: Grid3X3,
  },
  {
    title: 'Lighting Analysis',
    description: 'Exposure, contrast, highlights, and shadow behavior.',
    icon: SunMedium,
  },
  {
    title: 'Color Analysis',
    description: 'Palette, temperature, harmony, and color relationships.',
    icon: Palette,
  },
  {
    title: 'Image Quality',
    description: 'Sharpness, noise, detail, and technical quality.',
    icon: Focus,
  },
]

export function PhotoAnalysisPage() {
  const { image, error, isLoading, selectImage, removeImage } = useImageUpload()
  const [analysisRequested, setAnalysisRequested] = useState(false)

  const handleSelect = async (file: File) => {
    setAnalysisRequested(false)
    await selectImage(file)
  }

  const handleRemove = () => {
    setAnalysisRequested(false)
    removeImage()
  }

  const moduleStatus = !image
    ? 'Awaiting photo'
    : analysisRequested
      ? 'Integration pending'
      : 'Ready to analyze'

  return (
    <div className="mx-auto max-w-[1560px]">
      <PageHeader
        eyebrow="Photo Analysis"
        title="Read the photograph, not just the pixels"
        description="Upload one image to prepare a structured photography review. Your preview stays local in this phase."
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(360px,0.7fr)]">
        <section>
          <div className="mb-3 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-[#e8e8ea]">
                Photo workspace
              </h2>
              <p className="mt-1 text-xs text-muted">
                One image per analysis session
              </p>
            </div>
            <span className="rounded-full border border-line px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-[#858790]">
              Local preview
            </span>
          </div>
          <ImageUploadPanel
            image={image}
            error={error}
            isLoading={isLoading}
            onSelect={handleSelect}
            onRemove={handleRemove}
            minHeightClass="min-h-[500px] xl:min-h-[620px]"
          />
        </section>

        <aside className="pm-panel h-fit overflow-hidden xl:sticky xl:top-8">
          <div className="border-b border-line px-5 py-5 sm:px-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-[#ececee]">
                  Analysis workspace
                </h2>
                <p className="mt-1.5 text-xs leading-5 text-muted">
                  Modules remain empty until the AI service is connected.
                </p>
              </div>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-hover">
                <Aperture size={18} />
              </span>
            </div>
          </div>

          <div className="divide-y divide-line">
            {analysisModules.map((module) => {
              const Icon = module.icon
              return (
                <div key={module.title} className="px-5 py-4 sm:px-6">
                  <div className="flex gap-3.5">
                    <Icon
                      size={17}
                      strokeWidth={1.7}
                      className="mt-0.5 shrink-0 text-[#777982]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-xs font-semibold text-[#dfe0e3]">
                          {module.title}
                        </h3>
                        <span className="text-[10px] uppercase tracking-wider text-[#6f7179]">
                          {moduleStatus}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-5 text-muted">
                        {module.description}
                      </p>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="border-t border-line p-5 sm:p-6">
            <button
              type="button"
              className="pm-button-primary w-full"
              disabled={!image || analysisRequested}
              onClick={() => setAnalysisRequested(true)}
            >
              {analysisRequested ? <Clock3 size={16} /> : <Sparkles size={16} />}
              {analysisRequested
                ? 'Analyze Photo · Integration pending'
                : 'Analyze Photo'}
            </button>
            <p className="mt-3 text-center text-[11px] leading-5 text-[#777982]">
              {analysisRequested
                ? 'No request was sent. The analysis backend is not connected yet.'
                : image
                  ? 'Ready for a future analysis service. No result is generated locally.'
                  : 'Upload a supported photo to enable analysis.'}
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}

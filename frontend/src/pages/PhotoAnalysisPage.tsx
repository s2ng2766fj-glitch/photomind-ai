import {
  Aperture,
  Focus,
  Grid3X3,
  LoaderCircle,
  Palette,
  ScanSearch,
  Sparkles,
  SunMedium,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { AICritiqueResults } from '../components/AICritiqueResults'
import { AnalysisResults } from '../components/AnalysisResults'
import { ImageUploadPanel } from '../components/ImageUploadPanel'
import { PageHeader } from '../components/PageHeader'
import { useImageUpload } from '../hooks/useImageUpload'
import { analyzePhoto } from '../services/analysis'
import { ApiRequestError } from '../services/api'
import type { AIImageAnalysisResponse, ImageAnalysisResponse } from '../types/analysis'

const aiAnalysisEnabled = import.meta.env.VITE_ENABLE_AI_ANALYSIS === 'true'

function isAIResult(result: ImageAnalysisResponse): result is AIImageAnalysisResponse {
  return 'ai_analysis' in result
}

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
    description: 'Luminance, contrast, highlights, and shadow distribution.',
    icon: SunMedium,
  },
  {
    title: 'Color Analysis',
    description: 'RGB channel and HSV saturation statistics.',
    icon: Palette,
  },
  {
    title: 'Image Quality',
    description: 'Relative edge detail from variance of Laplacian.',
    icon: Focus,
  },
]

export function PhotoAnalysisPage() {
  const { image, error, isLoading, selectImage, removeImage } = useImageUpload()
  const [analysisResult, setAnalysisResult] =
    useState<ImageAnalysisResponse | null>(null)
  const [analysisError, setAnalysisError] = useState<string | null>(null)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const analysisRequestRef = useRef(0)
  const abortControllerRef = useRef<AbortController | null>(null)

  const clearAnalysis = () => {
    analysisRequestRef.current += 1
    abortControllerRef.current?.abort()
    abortControllerRef.current = null
    setAnalysisResult(null)
    setAnalysisError(null)
    setIsAnalyzing(false)
  }

  const handleSelect = async (file: File) => {
    clearAnalysis()
    await selectImage(file)
  }

  const handleRemove = () => {
    clearAnalysis()
    removeImage()
  }

  const handleAnalyze = async () => {
    if (!image || isAnalyzing) return

    const requestId = analysisRequestRef.current + 1
    analysisRequestRef.current = requestId
    const controller = new AbortController()
    abortControllerRef.current?.abort()
    abortControllerRef.current = controller
    setIsAnalyzing(true)
    setAnalysisResult(null)
    setAnalysisError(null)

    try {
      const result = await analyzePhoto(image.file, controller.signal)
      if (requestId === analysisRequestRef.current) {
        setAnalysisResult(result)
      }
    } catch (requestError: unknown) {
      if (controller.signal.aborted) return
      if (requestId === analysisRequestRef.current) {
        setAnalysisError(
          requestError instanceof ApiRequestError
            ? requestError.message
            : 'The image could not be analyzed. Check the backend connection and try again.',
        )
      }
    } finally {
      if (requestId === analysisRequestRef.current) {
        setIsAnalyzing(false)
        abortControllerRef.current = null
      }
    }
  }

  useEffect(() => {
    return () => abortControllerRef.current?.abort()
  }, [])

  const getModuleStatus = (title: string) => {
    if (!aiAnalysisEnabled && (title === 'Scene Recognition' || title === 'Composition Analysis')) {
      return 'Unavailable'
    }
    if (!image) return 'Awaiting photo'
    if (isAnalyzing) return 'Processing'
    if (analysisResult) {
      return isAIResult(analysisResult) && title !== 'Image Quality' ? 'AI analyzed' : 'Measured'
    }
    return 'Ready to analyze'
  }

  return (
    <div className="mx-auto max-w-[1560px]">
      <PageHeader
        eyebrow="Photo Analysis"
        title="Read the photograph, not just the pixels"
        description={aiAnalysisEnabled
          ? 'Combine objective OpenCV measurements and EXIF with Gemini visual interpretation. Files are processed in memory and are not retained by the server.'
          : 'Explore objective OpenCV measurements and EXIF metadata. Uploaded photos are processed in memory and are not retained by the server.'}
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
                  {aiAnalysisEnabled
                    ? 'Objective metrics and Gemini visual analysis remain clearly separated.'
                    : 'Objective image metrics are available. AI visual analysis is currently disabled.'}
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
                          {getModuleStatus(module.title)}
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
            {analysisError && (
              <div
                className="mb-4 rounded-xl border border-rose-400/25 bg-rose-400/[0.06] px-3.5 py-3 text-xs leading-5 text-rose-200"
                role="alert"
              >
                {analysisError}
              </div>
            )}
            <button
              type="button"
              className="pm-button-primary w-full"
              disabled={!image || isAnalyzing}
              onClick={() => void handleAnalyze()}
            >
              {isAnalyzing ? (
                <LoaderCircle size={16} className="animate-spin" />
              ) : (
                <Sparkles size={16} />
              )}
              {isAnalyzing
                ? aiAnalysisEnabled ? 'Analyzing photo with Gemini…' : 'Analyzing photo…'
                : analysisError
                  ? 'Retry Analysis'
                  : 'Analyze Photo'}
            </button>
            <p className="mt-3 text-center text-[11px] leading-5 text-[#777982]">
              {isAnalyzing
                ? aiAnalysisEnabled
                  ? 'Validating the image, computing objective metrics, then requesting one Gemini analysis.'
                  : 'Validating the image and computing objective metrics.'
                : analysisResult
                  ? isAIResult(analysisResult)
                    ? `Analysis complete with ${analysisResult.model}.`
                    : 'Objective image analysis complete.'
                  : image
                    ? aiAnalysisEnabled ? 'Ready for one online visual analysis request.' : 'Ready to analyze image metrics.'
                    : 'Upload a supported photo to enable analysis.'}
            </p>
          </div>
        </aside>
      </div>

      {analysisResult && (
        <>
          {isAIResult(analysisResult) && <AICritiqueResults result={analysisResult} />}
          <AnalysisResults result={analysisResult} />
        </>
      )}
    </div>
  )
}

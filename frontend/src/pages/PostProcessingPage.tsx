import {
  AlertTriangle,
  Check,
  Download,
  ImageIcon,
  LoaderCircle,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  WandSparkles,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ImageUploadPanel } from '../components/ImageUploadPanel'
import { PageHeader } from '../components/PageHeader'
import { ParameterSlider } from '../components/ParameterSlider'
import { useImageUpload } from '../hooks/useImageUpload'
import { ApiRequestError } from '../services/api'
import { getPostProcessingRecommendation } from '../services/recommendations'
import type {
  LightroomParameterId,
  LightroomParameterRecommendation,
  ParameterUnit,
  PostProcessingRecommendation,
  RecommendationSource,
} from '../types/recommendations'

const presets = ['Neutral', 'Clean Color', 'Cinematic', 'Monochrome']

function signedInteger(value: number): string {
  return value > 0 ? `+${value}` : String(value)
}

function formatParameterValue(value: number, unit: ParameterUnit): string {
  if (unit === 'ev') {
    return `${value > 0 ? '+' : ''}${value.toFixed(2)} EV`
  }
  return signedInteger(value)
}

function sourceLabel(source: RecommendationSource): string {
  if (source === 'rule_based') return 'Rule-based image metrics'
  if (source === 'gemini') return 'Gemini visual analysis'
  return 'Manual values'
}

interface RecommendationParameterProps {
  parameter: LightroomParameterRecommendation
  onChange: (value: number) => void
  onApply: () => void
  onReset: () => void
}

function RecommendationParameter({
  parameter,
  onChange,
  onApply,
  onReset,
}: RecommendationParameterProps) {
  const hasRecommendation = parameter.adjustment_direction !== 'none'
  const recommendationApplied =
    parameter.current_value === parameter.recommended_value
  const atOriginal = parameter.current_value === parameter.original_value

  return (
    <div className="border-b border-line py-4 last:border-0">
      <ParameterSlider
        label={parameter.parameter_name}
        value={parameter.current_value}
        min={parameter.minimum_value}
        max={parameter.maximum_value}
        step={parameter.step}
        displayValue={formatParameterValue(
          parameter.current_value,
          parameter.unit,
        )}
        onChange={onChange}
      />

      <div className="grid grid-cols-3 gap-2 text-[10px]">
        <div className="rounded-lg bg-[#17181b] px-2.5 py-2">
          <p className="uppercase tracking-wider text-[#686a72]">Original</p>
          <p className="mt-1 font-mono text-[#a7a9b0]">
            {formatParameterValue(parameter.original_value, parameter.unit)}
          </p>
        </div>
        <div className="rounded-lg bg-accent/[0.07] px-2.5 py-2">
          <p className="uppercase tracking-wider text-[#7773a9]">Suggested</p>
          <p className="mt-1 font-mono text-accent-hover">
            {formatParameterValue(parameter.recommended_value, parameter.unit)}
          </p>
        </div>
        <div className="rounded-lg bg-[#17181b] px-2.5 py-2">
          <p className="uppercase tracking-wider text-[#686a72]">Current</p>
          <p className="mt-1 font-mono text-[#d9d9dc]">
            {formatParameterValue(parameter.current_value, parameter.unit)}
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-[10px] uppercase tracking-wider">
        <span
          className={`rounded-full border px-2 py-1 ${
            hasRecommendation
              ? 'border-accent/30 bg-accent/[0.06] text-accent-hover'
              : 'border-line text-[#777982]'
          }`}
        >
          {hasRecommendation
            ? `${parameter.adjustment_direction} · ${parameter.priority}`
            : 'No adjustment'}
        </span>
        <span className="text-[#72747c]">
          {Math.round(parameter.confidence * 100)}% confidence
        </span>
        <span className="text-[#5f6168]">{parameter.xmp_field}</span>
      </div>

      <p className="mt-3 text-[11px] leading-5 text-[#989aa2]">
        {parameter.adjustment_reason}
      </p>
      {parameter.parameter_id === 'temperature_shift' && (
        <p className="mt-2 text-[10px] leading-5 text-amber-200/70">
          {parameter.value_note}
        </p>
      )}

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          className="rounded-lg border border-accent/30 px-2.5 py-1.5 text-[10px] font-medium text-accent-hover transition hover:bg-accent/[0.08] disabled:cursor-not-allowed disabled:opacity-35"
          disabled={!hasRecommendation || recommendationApplied}
          onClick={onApply}
        >
          Apply suggestion
        </button>
        <button
          type="button"
          className="rounded-lg border border-line px-2.5 py-1.5 text-[10px] font-medium text-[#92949c] transition hover:bg-white/[0.03] disabled:cursor-not-allowed disabled:opacity-35"
          disabled={atOriginal}
          onClick={onReset}
        >
          Reset parameter
        </button>
      </div>
    </div>
  )
}

export function PostProcessingPage() {
  const { image, error, isLoading, selectImage, removeImage } = useImageUpload()
  const [recommendation, setRecommendation] =
    useState<PostProcessingRecommendation | null>(null)
  const [recommendationError, setRecommendationError] = useState<string | null>(
    null,
  )
  const [isRecommending, setIsRecommending] = useState(false)
  const [selectedPreset, setSelectedPreset] = useState('Neutral')
  const requestIdRef = useRef(0)
  const abortControllerRef = useRef<AbortController | null>(null)

  const clearRecommendation = () => {
    requestIdRef.current += 1
    abortControllerRef.current?.abort()
    abortControllerRef.current = null
    setRecommendation(null)
    setRecommendationError(null)
    setIsRecommending(false)
    setSelectedPreset('Neutral')
  }

  const handleSelect = async (file: File) => {
    clearRecommendation()
    await selectImage(file)
  }

  const handleRemove = () => {
    clearRecommendation()
    removeImage()
  }

  const generateRecommendation = async () => {
    if (!image || isRecommending) return

    const requestId = requestIdRef.current + 1
    requestIdRef.current = requestId
    const controller = new AbortController()
    abortControllerRef.current?.abort()
    abortControllerRef.current = controller
    setRecommendation(null)
    setRecommendationError(null)
    setIsRecommending(true)

    try {
      const result = await getPostProcessingRecommendation(
        image.file,
        controller.signal,
      )
      if (requestId === requestIdRef.current) {
        setRecommendation(result)
      }
    } catch (requestError: unknown) {
      if (controller.signal.aborted) return
      if (requestId === requestIdRef.current) {
        setRecommendationError(
          requestError instanceof ApiRequestError
            ? requestError.message
            : 'Rule-based recommendations could not be generated. Check the backend and try again.',
        )
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setIsRecommending(false)
        abortControllerRef.current = null
      }
    }
  }

  useEffect(() => {
    return () => abortControllerRef.current?.abort()
  }, [])

  const updateParameter = (parameterId: LightroomParameterId, value: number) => {
    setRecommendation((current) =>
      current
        ? {
            ...current,
            parameters: current.parameters.map((parameter) =>
              parameter.parameter_id === parameterId
                ? { ...parameter, current_value: value }
                : parameter,
            ),
          }
        : current,
    )
  }

  const applyParameter = (parameterId: LightroomParameterId) => {
    setRecommendation((current) =>
      current
        ? {
            ...current,
            parameters: current.parameters.map((parameter) =>
              parameter.parameter_id === parameterId
                ? {
                    ...parameter,
                    current_value: parameter.recommended_value,
                  }
                : parameter,
            ),
          }
        : current,
    )
  }

  const resetParameter = (parameterId: LightroomParameterId) => {
    setRecommendation((current) =>
      current
        ? {
            ...current,
            parameters: current.parameters.map((parameter) =>
              parameter.parameter_id === parameterId
                ? { ...parameter, current_value: parameter.original_value }
                : parameter,
            ),
          }
        : current,
    )
  }

  const applyAllSuggestions = () => {
    setRecommendation((current) =>
      current
        ? {
            ...current,
            parameters: current.parameters.map((parameter) => ({
              ...parameter,
              current_value: parameter.recommended_value,
            })),
          }
        : current,
    )
  }

  const resetAllParameters = () => {
    setRecommendation((current) =>
      current
        ? {
            ...current,
            parameters: current.parameters.map((parameter) => ({
              ...parameter,
              current_value: parameter.original_value,
            })),
          }
        : current,
    )
    setSelectedPreset('Neutral')
  }

  const parameterMap = useMemo(
    () =>
      new Map(
        recommendation?.parameters.map((parameter) => [
          parameter.parameter_id,
          parameter,
        ]) ?? [],
      ),
    [recommendation],
  )

  const allSuggestionsApplied =
    recommendation?.parameters.every(
      (parameter) => parameter.current_value === parameter.recommended_value,
    ) ?? false
  const allParametersOriginal =
    recommendation?.parameters.every(
      (parameter) => parameter.current_value === parameter.original_value,
    ) ?? true

  return (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader
        eyebrow="Post-processing Studio"
        title="Shape the edit with precision"
        description="Generate conservative Lightroom starting points from objective image metrics, then keep full manual control. No AI call, rendering, or XMP export occurs in this phase."
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.45fr)_440px]">
        <div className="min-w-0 space-y-6">
          <section>
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[#e8e8ea]">
                  Image preview
                </h2>
                <p className="mt-1 text-xs text-muted">
                  Original image workspace
                </p>
              </div>
              <span className="rounded-full border border-line px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-[#858790]">
                Original only
              </span>
            </div>
            <ImageUploadPanel
              image={image}
              error={error}
              isLoading={isLoading}
              onSelect={handleSelect}
              onRemove={handleRemove}
              minHeightClass="min-h-[390px] lg:min-h-[480px]"
            />
          </section>

          <section className="pm-panel overflow-hidden">
            <div className="border-b border-line px-5 py-4 sm:px-6">
              <h2 className="text-sm font-semibold text-[#e8e8ea]">
                Original / effect comparison
              </h2>
              <p className="mt-1 text-xs text-muted">
                Effect rendering will be connected in Phase 6.
              </p>
            </div>
            <div className="grid gap-px bg-line sm:grid-cols-2">
              <div className="flex min-h-56 flex-col bg-[#151619]">
                <span className="border-b border-line px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-[#858790]">
                  Original
                </span>
                <div className="flex flex-1 items-center justify-center p-4">
                  {image ? (
                    <img
                      src={image.previewUrl}
                      alt="Original comparison preview"
                      className="max-h-72 w-full object-contain"
                    />
                  ) : (
                    <div className="text-center text-[#696b73]">
                      <ImageIcon size={24} className="mx-auto" />
                      <p className="mt-3 text-xs">Upload a photo to compare</p>
                    </div>
                  )}
                </div>
              </div>
              <div className="flex min-h-56 flex-col bg-[#151619]">
                <span className="border-b border-line px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-[#858790]">
                  Effect preview
                </span>
                <div className="flex flex-1 items-center justify-center p-6 text-center">
                  <div className="max-w-xs text-[#696b73]">
                    <WandSparkles size={24} className="mx-auto" />
                    <p className="mt-3 text-xs font-medium text-[#9a9ca4]">
                      Preview renderer not connected
                    </p>
                    <p className="mt-1.5 text-[11px] leading-5">
                      Parameter changes do not alter the uploaded image in this
                      phase.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {recommendation && (
            <section className="pm-panel p-5 sm:p-6" aria-live="polite">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="pm-kicker">Editing strategy</p>
                  <h2 className="mt-2 text-lg font-semibold text-[#eeeeef]">
                    Conservative starting point
                  </h2>
                </div>
                <span className="rounded-full border border-accent/30 bg-accent/[0.06] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-accent-hover">
                  {sourceLabel(recommendation.recommendation_source)}
                </span>
              </div>
              <p className="mt-4 text-sm leading-7 text-[#b2b3b9]">
                {recommendation.overall_strategy}
              </p>
              <div className="mt-5 border-t border-line pt-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
                  <AlertTriangle size={14} />
                  Recommendation limits
                </div>
                <ul className="mt-3 space-y-2 text-[11px] leading-5 text-[#9f9580]">
                  {recommendation.warnings.map((warning) => (
                    <li key={warning} className="flex gap-2">
                      <span aria-hidden="true">•</span>
                      <span>{warning}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          )}

          <section className="pm-panel p-5 sm:p-6">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[#e8e8ea]">
                  Style preset
                </h2>
                <p className="mt-1 text-xs text-muted">
                  Manual reference only · does not overwrite recommendations
                </p>
              </div>
              <span className="text-xs text-[#777982]">
                Selected: {selectedPreset}
              </span>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {presets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`rounded-xl border px-3 py-3 text-xs font-medium transition ${
                    selectedPreset === preset
                      ? 'border-accent/60 bg-accent-soft text-white'
                      : 'border-line bg-[#18191c] text-muted hover:border-[#474951] hover:text-[#dddddf]'
                  }`}
                  onClick={() => setSelectedPreset(preset)}
                >
                  {preset}
                </button>
              ))}
            </div>
          </section>
        </div>

        <aside className="pm-panel h-fit overflow-hidden xl:sticky xl:top-8">
          <div className="border-b border-line px-5 py-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <SlidersHorizontal size={16} className="text-accent-hover" />
                  <h2 className="text-sm font-semibold text-[#ececee]">
                    Lightroom parameters
                  </h2>
                </div>
                <p className="mt-1.5 text-xs leading-5 text-muted">
                  {recommendation
                    ? `${recommendation.provider} · rule-based, not AI`
                    : 'No recommendation has been generated'}
                </p>
              </div>
              {recommendation && (
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/[0.08] text-accent-hover">
                  <Check size={15} />
                </span>
              )}
            </div>

            <button
              type="button"
              className="pm-button-primary mt-4 w-full"
              disabled={!image || isRecommending}
              onClick={() => void generateRecommendation()}
            >
              {isRecommending ? (
                <LoaderCircle size={16} className="animate-spin" />
              ) : (
                <Sparkles size={16} />
              )}
              {isRecommending
                ? 'Computing image metrics…'
                : recommendationError
                  ? 'Retry rule analysis'
                  : recommendation
                    ? 'Recalculate suggestions'
                    : 'Generate rule suggestions'}
            </button>

            {recommendationError && (
              <p
                className="mt-3 rounded-lg border border-rose-400/20 bg-rose-400/[0.05] px-3 py-2.5 text-xs leading-5 text-rose-200"
                role="alert"
              >
                {recommendationError}
              </p>
            )}
          </div>

          {!recommendation ? (
            <div className="px-6 py-12 text-center">
              <SlidersHorizontal size={24} className="mx-auto text-[#5f6169]" />
              <p className="mt-4 text-sm font-medium text-[#b8b9bf]">
                {image ? 'Ready for offline analysis' : 'Upload a photo first'}
              </p>
              <p className="mt-2 text-xs leading-5 text-[#73757d]">
                {image
                  ? 'Generate conservative starting values from OpenCV and EXIF. No Gemini request will be made.'
                  : 'Parameters remain empty until real image metrics are available.'}
              </p>
            </div>
          ) : (
            <>
              <div className="flex gap-2 border-b border-line px-5 py-4">
                <button
                  type="button"
                  className="flex-1 rounded-lg border border-accent/30 bg-accent/[0.06] px-3 py-2 text-xs font-medium text-accent-hover transition hover:bg-accent/[0.1] disabled:cursor-not-allowed disabled:opacity-35"
                  disabled={allSuggestionsApplied}
                  onClick={applyAllSuggestions}
                >
                  Apply all suggestions
                </button>
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-xs text-[#b8b9bf] transition hover:bg-white/[0.04] disabled:cursor-not-allowed disabled:opacity-35"
                  disabled={allParametersOriginal}
                  onClick={resetAllParameters}
                >
                  <RotateCcw size={13} />
                  Reset all
                </button>
              </div>

              <div className="px-5 xl:max-h-[calc(100vh-330px)] xl:overflow-y-auto">
                {recommendation.adjustment_groups.map((group) => {
                  const parameters = group.parameter_ids
                    .map((parameterId) => parameterMap.get(parameterId))
                    .filter(
                      (
                        parameter,
                      ): parameter is LightroomParameterRecommendation =>
                        parameter !== undefined,
                    )

                  return (
                    <section
                      key={group.group_id}
                      className="border-b border-line py-5 last:border-0"
                    >
                      <div className="mb-2 flex items-center justify-between gap-3">
                        <h3 className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#777982]">
                          {group.group_name}
                        </h3>
                        <span className="text-[9px] uppercase tracking-wider text-[#62646c]">
                          {group.priority} priority
                        </span>
                      </div>
                      <p className="mb-1 text-[10px] leading-5 text-[#676971]">
                        {group.summary}
                      </p>
                      {parameters.map((parameter) => (
                        <RecommendationParameter
                          key={parameter.parameter_id}
                          parameter={parameter}
                          onChange={(value) =>
                            updateParameter(parameter.parameter_id, value)
                          }
                          onApply={() =>
                            applyParameter(parameter.parameter_id)
                          }
                          onReset={() =>
                            resetParameter(parameter.parameter_id)
                          }
                        />
                      ))}
                    </section>
                  )
                })}
              </div>
            </>
          )}

          <div className="border-t border-line p-5">
            <button
              type="button"
              className="pm-button-secondary w-full"
              disabled
              title="XMP export is reserved for Phase 7"
            >
              <Download size={16} />
              Export XMP · Phase 7
            </button>
            <p className="mt-3 text-center text-[11px] leading-5 text-[#777982]">
              XMP field IDs are prepared, but no file is generated.
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}

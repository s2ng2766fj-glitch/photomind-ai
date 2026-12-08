import {
  Download,
  ImageIcon,
  RotateCcw,
  SlidersHorizontal,
  WandSparkles,
} from 'lucide-react'
import { useState } from 'react'
import { ImageUploadPanel } from '../components/ImageUploadPanel'
import { PageHeader } from '../components/PageHeader'
import { ParameterSlider } from '../components/ParameterSlider'
import { useImageUpload } from '../hooks/useImageUpload'

interface LightroomParameters {
  exposure: number
  contrast: number
  highlights: number
  shadows: number
  whites: number
  blacks: number
  temperature: number
  tint: number
  vibrance: number
  saturation: number
  sharpening: number
  noiseReduction: number
}

type ParameterKey = keyof LightroomParameters

interface ParameterDefinition {
  key: ParameterKey
  label: string
  min: number
  max: number
  step: number
  format: (value: number) => string
}

interface ParameterGroup {
  title: string
  parameters: ParameterDefinition[]
}

const DEFAULT_PARAMETERS: LightroomParameters = {
  exposure: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  whites: 0,
  blacks: 0,
  temperature: 0,
  tint: 0,
  vibrance: 0,
  saturation: 0,
  sharpening: 0,
  noiseReduction: 0,
}

const signedInteger = (value: number) =>
  value > 0 ? `+${value}` : String(value)
const signedDecimal = (value: number) =>
  value > 0 ? `+${value.toFixed(2)}` : value.toFixed(2)

const parameterGroups: ParameterGroup[] = [
  {
    title: 'Basic',
    parameters: [
      {
        key: 'exposure',
        label: 'Exposure',
        min: -5,
        max: 5,
        step: 0.05,
        format: signedDecimal,
      },
      {
        key: 'contrast',
        label: 'Contrast',
        min: -100,
        max: 100,
        step: 1,
        format: signedInteger,
      },
      {
        key: 'highlights',
        label: 'Highlights',
        min: -100,
        max: 100,
        step: 1,
        format: signedInteger,
      },
      {
        key: 'shadows',
        label: 'Shadows',
        min: -100,
        max: 100,
        step: 1,
        format: signedInteger,
      },
      {
        key: 'whites',
        label: 'Whites',
        min: -100,
        max: 100,
        step: 1,
        format: signedInteger,
      },
      {
        key: 'blacks',
        label: 'Blacks',
        min: -100,
        max: 100,
        step: 1,
        format: signedInteger,
      },
    ],
  },
  {
    title: 'Color',
    parameters: [
      {
        key: 'temperature',
        label: 'Temperature',
        min: -100,
        max: 100,
        step: 1,
        format: signedInteger,
      },
      {
        key: 'tint',
        label: 'Tint',
        min: -100,
        max: 100,
        step: 1,
        format: signedInteger,
      },
      {
        key: 'vibrance',
        label: 'Vibrance',
        min: -100,
        max: 100,
        step: 1,
        format: signedInteger,
      },
      {
        key: 'saturation',
        label: 'Saturation',
        min: -100,
        max: 100,
        step: 1,
        format: signedInteger,
      },
    ],
  },
  {
    title: 'Detail',
    parameters: [
      {
        key: 'sharpening',
        label: 'Sharpening',
        min: 0,
        max: 150,
        step: 1,
        format: String,
      },
      {
        key: 'noiseReduction',
        label: 'Noise Reduction',
        min: 0,
        max: 100,
        step: 1,
        format: String,
      },
    ],
  },
]

const presets = ['Neutral', 'Clean Color', 'Cinematic', 'Monochrome']

export function PostProcessingPage() {
  const { image, error, isLoading, selectImage, removeImage } = useImageUpload()
  const [parameters, setParameters] =
    useState<LightroomParameters>(DEFAULT_PARAMETERS)
  const [selectedPreset, setSelectedPreset] = useState('Neutral')

  const updateParameter = (key: ParameterKey, value: number) => {
    setParameters((current) => ({ ...current, [key]: value }))
  }

  const resetParameters = () => {
    setParameters({ ...DEFAULT_PARAMETERS })
    setSelectedPreset('Neutral')
  }

  return (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader
        eyebrow="Post-processing Studio"
        title="Shape the edit with precision"
        description="A Lightroom-inspired control surface for manual exploration. Adjustments are local UI values only and are not rendered into the photo yet."
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.45fr)_420px]">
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
                Rendering offline
              </span>
            </div>
            <ImageUploadPanel
              image={image}
              error={error}
              isLoading={isLoading}
              onSelect={selectImage}
              onRemove={removeImage}
              minHeightClass="min-h-[390px] lg:min-h-[480px]"
            />
          </section>

          <section className="pm-panel overflow-hidden">
            <div className="border-b border-line px-5 py-4 sm:px-6">
              <h2 className="text-sm font-semibold text-[#e8e8ea]">
                Original / effect comparison
              </h2>
              <p className="mt-1 text-xs text-muted">
                Effect rendering will be connected in a later phase.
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
                      Slider changes do not alter the uploaded image in this
                      phase.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="pm-panel p-5 sm:p-6">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[#e8e8ea]">
                  Style preset
                </h2>
                <p className="mt-1 text-xs text-muted">
                  Selection only · presets do not change parameters yet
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
          <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-5">
            <div>
              <div className="flex items-center gap-2">
                <SlidersHorizontal size={16} className="text-accent-hover" />
                <h2 className="text-sm font-semibold text-[#ececee]">
                  Lightroom parameters
                </h2>
              </div>
              <p className="mt-1.5 text-xs leading-5 text-muted">
                Manual values · no AI recommendation applied
              </p>
            </div>
            <button
              type="button"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-2.5 text-xs text-[#b8b9bf] transition hover:bg-white/[0.04] hover:text-white"
              onClick={resetParameters}
            >
              <RotateCcw size={13} />
              Reset
            </button>
          </div>

          <div className="px-5 xl:max-h-[calc(100vh-250px)] xl:overflow-y-auto">
            {parameterGroups.map((group) => (
              <section
                key={group.title}
                className="border-b border-line py-5 last:border-0"
              >
                <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#777982]">
                  {group.title}
                </h3>
                {group.parameters.map((parameter) => (
                  <ParameterSlider
                    key={parameter.key}
                    label={parameter.label}
                    value={parameters[parameter.key]}
                    min={parameter.min}
                    max={parameter.max}
                    step={parameter.step}
                    displayValue={parameter.format(parameters[parameter.key])}
                    onChange={(value) =>
                      updateParameter(parameter.key, value)
                    }
                  />
                ))}
              </section>
            ))}
          </div>

          <div className="border-t border-line p-5">
            <button
              type="button"
              className="pm-button-secondary w-full"
              disabled
              title="Backend XMP export is not connected yet"
            >
              <Download size={16} />
              Export XMP · Integration pending
            </button>
            <p className="mt-3 text-center text-[11px] leading-5 text-[#777982]">
              No XMP file is generated in this phase.
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}

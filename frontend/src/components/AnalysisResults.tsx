import {
  AlertTriangle,
  Camera,
  CircleGauge,
  Focus,
  ImageIcon,
  Palette,
  SunMedium,
} from 'lucide-react'
import type { ReactNode } from 'react'
import type { ImageAnalysisResponse } from '../types/analysis'
import { HistogramChart } from './HistogramChart'

interface AnalysisResultsProps {
  result: ImageAnalysisResponse
}

interface MetricProps {
  label: string
  value: ReactNode
  detail?: string
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function formatNumber(value: number, digits = 2): string {
  return value.toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

function formatPercent(ratio: number): string {
  return `${formatNumber(ratio * 100, 2)}%`
}

function unavailable(value: ReactNode | null | undefined): ReactNode {
  return value ?? <span className="text-[#6f7179]">Unavailable</span>
}

function Metric({ label, value, detail }: MetricProps) {
  return (
    <div className="rounded-xl border border-line bg-[#18191c] px-4 py-3.5">
      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#74767e]">
        {label}
      </p>
      <div className="mt-2 text-lg font-medium tracking-tight text-[#eeeeef]">
        {value}
      </div>
      {detail && <p className="mt-1 text-[11px] text-muted">{detail}</p>}
    </div>
  )
}

function SectionHeading({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="mb-4 flex items-center gap-2.5">
      <span className="text-accent-hover">{icon}</span>
      <h3 className="text-sm font-semibold text-[#e7e7e9]">{children}</h3>
    </div>
  )
}

function ChannelBar({
  label,
  mean,
  standardDeviation,
  color,
}: {
  label: string
  mean: number
  standardDeviation: number
  color: string
}) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-xs">
        <span className="text-[#c5c6cb]">{label}</span>
        <span className="font-mono text-[11px] text-muted">
          μ {formatNumber(mean, 1)} · σ {formatNumber(standardDeviation, 1)}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-[#35373d]">
        <div
          className={`h-full rounded-full ${color}`}
          style={{ width: `${(mean / 255) * 100}%` }}
        />
      </div>
    </div>
  )
}

export function AnalysisResults({ result }: AnalysisResultsProps) {
  const { image_info, exposure, contrast, sharpness, color, exif, warnings } =
    result

  const exifRows: Array<[string, ReactNode | null]> = [
    ['Camera maker', exif.camera_make],
    ['Camera model', exif.camera_model],
    ['Lens', exif.lens_model],
    [
      'Focal length',
      exif.focal_length_mm === null ? null : `${formatNumber(exif.focal_length_mm, 1)} mm`,
    ],
    [
      'Aperture',
      exif.aperture_f_number === null
        ? null
        : `f/${formatNumber(exif.aperture_f_number, 1)}`,
    ],
    ['Shutter speed', exif.shutter_speed],
    ['ISO', exif.iso],
    ['Captured at', exif.captured_at],
  ]

  return (
    <section className="mt-10 border-t border-line pt-8" aria-live="polite">
      <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="pm-kicker">Computed analysis</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white">
            Objective image measurements
          </h2>
        </div>
        <p className="text-xs text-muted">OpenCV + Pillow · no AI inference</p>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <article className="pm-panel p-5 sm:p-6">
          <SectionHeading icon={<ImageIcon size={17} />}>
            Image information
          </SectionHeading>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Metric
              label="Dimensions"
              value={`${image_info.width} × ${image_info.height}`}
              detail={`${formatNumber(image_info.megapixels, 3)} MP`}
            />
            <Metric label="Format" value={image_info.format} />
            <Metric label="Color mode" value={image_info.color_mode} />
            <Metric
              label="File size"
              value={formatFileSize(image_info.file_size_bytes)}
            />
          </div>
        </article>

        <article className="pm-panel p-5 sm:p-6">
          <SectionHeading icon={<CircleGauge size={17} />}>
            Contrast &amp; edge detail
          </SectionHeading>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Metric
              label="Gray σ"
              value={formatNumber(contrast.grayscale_std_dev)}
              detail="0–255 luminance scale"
            />
            <Metric
              label="RMS contrast"
              value={formatNumber(contrast.normalized_rms_contrast, 4)}
              detail="Normalized 0–1"
            />
            <Metric
              label="Laplacian variance"
              value={formatNumber(sharpness.laplacian_variance)}
              detail="Relative edge reference"
            />
          </div>
          <p className="mt-4 flex items-start gap-2 text-[11px] leading-5 text-[#858790]">
            <Focus size={14} className="mt-0.5 shrink-0" />
            {sharpness.interpretation_note}
          </p>
        </article>

        <article className="pm-panel p-5 sm:p-6 xl:col-span-2">
          <SectionHeading icon={<SunMedium size={17} />}>
            Luminance &amp; exposure distribution
          </SectionHeading>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="rounded-xl border border-line bg-[#151619] p-4">
              <HistogramChart values={exposure.histogram} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Metric
                label="Mean luminance"
                value={formatNumber(exposure.mean_luminance)}
                detail="0 black · 255 white"
              />
              <Metric
                label="Luminance σ"
                value={formatNumber(exposure.luminance_std_dev)}
              />
              <Metric
                label="Shadow pixels"
                value={formatPercent(exposure.shadow_pixel_ratio)}
                detail={`≤ ${exposure.shadow_threshold}`}
              />
              <Metric
                label="Highlight pixels"
                value={formatPercent(exposure.highlight_pixel_ratio)}
                detail={`≥ ${exposure.highlight_threshold}`}
              />
            </div>
          </div>
        </article>

        <article className="pm-panel p-5 sm:p-6">
          <SectionHeading icon={<Palette size={17} />}>
            Color channel statistics
          </SectionHeading>
          <div className="space-y-5">
            <ChannelBar
              label="Red"
              mean={color.red.mean}
              standardDeviation={color.red.std_dev}
              color="bg-[#a56f78]"
            />
            <ChannelBar
              label="Green"
              mean={color.green.mean}
              standardDeviation={color.green.std_dev}
              color="bg-[#6d9a81]"
            />
            <ChannelBar
              label="Blue"
              mean={color.blue.mean}
              standardDeviation={color.blue.std_dev}
              color="bg-[#7189ae]"
            />
          </div>
          <div className="mt-6 grid grid-cols-2 gap-3">
            <Metric
              label="Average saturation"
              value={`${formatNumber(color.average_saturation_percent)}%`}
              detail={`HSV mean ${formatNumber(color.mean_saturation)}`}
            />
            <Metric
              label="Channel mean spread"
              value={formatNumber(color.channel_mean_spread)}
              detail={
                color.dominant_mean_channel
                  ? `Highest mean: ${color.dominant_mean_channel}`
                  : 'Channel means equal'
              }
            />
          </div>
          <p className="mt-4 text-[11px] leading-5 text-[#777982]">
            Channel means are objective measurements and do not by themselves
            diagnose a photographic color cast.
          </p>
        </article>

        <article className="pm-panel overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-4 sm:px-6">
            <SectionHeading icon={<Camera size={17} />}>EXIF metadata</SectionHeading>
            <span className="rounded-full border border-line px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-[#858790]">
              {exif.status}
            </span>
          </div>
          <dl className="divide-y divide-line px-5 sm:px-6">
            {exifRows.map(([label, value]) => (
              <div
                key={label}
                className="grid grid-cols-[130px_minmax(0,1fr)] gap-4 py-3 text-xs"
              >
                <dt className="text-[#777982]">{label}</dt>
                <dd className="text-right text-[#d3d4d8]">{unavailable(value)}</dd>
              </div>
            ))}
          </dl>
          <p className="border-t border-line px-5 py-3 text-[10px] leading-5 text-[#6f7179] sm:px-6">
            GPS metadata is intentionally neither extracted nor returned.
          </p>
        </article>
      </div>

      {warnings.length > 0 && (
        <div className="mt-5 rounded-2xl border border-amber-400/20 bg-amber-400/[0.045] p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
            <AlertTriangle size={15} />
            Analysis notes
          </div>
          <ul className="mt-3 space-y-2 text-xs leading-5 text-[#b9aa8a]">
            {warnings.map((warning) => (
              <li key={warning} className="flex gap-2">
                <span aria-hidden="true">•</span>
                <span>{warning}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

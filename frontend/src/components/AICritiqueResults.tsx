import {
  Aperture,
  Check,
  Grid3X3,
  Lightbulb,
  Palette,
  ScanSearch,
  Sparkles,
  SunMedium,
} from 'lucide-react'
import type { ReactNode } from 'react'
import type {
  AIImageAnalysisResponse,
  ImprovementSuggestion,
} from '../types/analysis'

interface AICritiqueResultsProps {
  result: AIImageAnalysisResponse
}

function AnalysisSection({
  icon,
  title,
  children,
}: {
  icon: ReactNode
  title: string
  children: ReactNode
}) {
  return (
    <article className="pm-panel p-5 sm:p-6">
      <div className="mb-4 flex items-center gap-2.5 text-accent-hover">
        {icon}
        <h3 className="text-sm font-semibold text-[#e7e7e9]">{title}</h3>
      </div>
      {children}
    </article>
  )
}

function TextList({ items }: { items: string[] }) {
  if (items.length === 0) {
    return <p className="text-xs text-[#73757d]">未发现需要单独列出的内容。</p>
  }

  return (
    <ul className="space-y-2 text-xs leading-5 text-[#bfc0c5]">
      {items.map((item) => (
        <li key={item} className="flex gap-2.5">
          <Check size={13} className="mt-1 shrink-0 text-accent-hover" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  )
}

function Suggestions({ items }: { items: ImprovementSuggestion[] }) {
  if (items.length === 0) {
    return (
      <p className="rounded-xl border border-line bg-[#18191c] px-4 py-3 text-xs text-[#858790]">
        模型未提出额外调整建议。
      </p>
    )
  }

  return (
    <div className="space-y-3">
      {items.map((item, index) => (
        <div
          key={`${item.problem}-${index}`}
          className="rounded-xl border border-line bg-[#18191c] px-4 py-4"
        >
          <p className="text-xs font-medium text-[#e2e2e5]">{item.problem}</p>
          <p className="mt-2 text-xs leading-5 text-[#c4c5ca]">
            {item.recommendation}
          </p>
          <p className="mt-2 text-[11px] leading-5 text-[#7f8189]">
            原因：{item.reason}
          </p>
        </div>
      ))}
    </div>
  )
}

export function AICritiqueResults({ result }: AICritiqueResultsProps) {
  const analysis = result.ai_analysis

  return (
    <section className="mt-10 border-t border-line pt-8" aria-live="polite">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="pm-kicker">Gemini visual analysis</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white">
            {analysis.overall_review.title}
          </h2>
        </div>
        <div className="text-left text-[11px] leading-5 text-[#777982] sm:text-right">
          <p>{result.model}</p>
          <p>{(result.elapsed_ms / 1000).toFixed(2)}s · structured output</p>
        </div>
      </div>

      <div className="mb-5 rounded-2xl border border-accent/20 bg-accent/[0.045] p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <Sparkles size={17} className="mt-0.5 shrink-0 text-accent-hover" />
          <div>
            <p className="text-sm font-medium text-[#ededee]">综合点评</p>
            <p className="mt-2 text-sm leading-7 text-[#bfc0c5]">
              {analysis.overall_review.summary}
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <AnalysisSection icon={<ScanSearch size={17} />} title="场景识别">
          <p className="text-lg font-medium text-[#ececee]">
            {analysis.scene.category}
          </p>
          <p className="mt-2 text-xs leading-6 text-[#aeb0b6]">
            {analysis.scene.description}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {analysis.scene.main_subjects.map((subject) => (
              <span
                key={subject}
                className="rounded-full border border-line bg-[#18191c] px-3 py-1 text-[11px] text-[#bfc0c5]"
              >
                {subject}
              </span>
            ))}
          </div>
          {analysis.scene.uncertainty_note && (
            <p className="mt-4 text-[11px] leading-5 text-[#858790]">
              不确定性：{analysis.scene.uncertainty_note}
            </p>
          )}
        </AnalysisSection>

        <AnalysisSection icon={<Aperture size={17} />} title="摄影风格">
          <p className="text-lg font-medium text-[#ececee]">
            {analysis.photography_style.style}
          </p>
          <div className="mt-3">
            <TextList items={analysis.photography_style.characteristics} />
          </div>
          <p className="mt-4 border-t border-line pt-4 text-xs leading-6 text-[#93959d]">
            {analysis.photography_style.possible_intent}
          </p>
        </AnalysisSection>

        <AnalysisSection icon={<Grid3X3 size={17} />} title="构图分析">
          <p className="mb-4 text-xs leading-6 text-[#aeb0b6]">
            {analysis.composition.summary}
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[#777982]">
                优点
              </p>
              <TextList items={analysis.composition.strengths} />
            </div>
            <div>
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[#777982]">
                可关注处
              </p>
              <TextList items={analysis.composition.issues} />
            </div>
          </div>
          <div className="mt-5">
            <Suggestions items={analysis.composition.suggestions} />
          </div>
        </AnalysisSection>

        <AnalysisSection icon={<SunMedium size={17} />} title="光线分析">
          <p className="mb-4 text-xs leading-6 text-[#aeb0b6]">
            {analysis.lighting.summary}
          </p>
          <TextList items={analysis.lighting.observations} />
          <div className="mt-5">
            <Suggestions items={analysis.lighting.suggestions} />
          </div>
        </AnalysisSection>

        <AnalysisSection icon={<Palette size={17} />} title="色彩分析">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs leading-6 text-[#aeb0b6]">
              {analysis.color_analysis.summary}
            </p>
            <span className="rounded-full border border-line px-3 py-1 text-[11px] text-[#adafb6]">
              {analysis.color_analysis.color_temperature}
            </span>
          </div>
          <div className="my-4 flex flex-wrap gap-2">
            {analysis.color_analysis.dominant_colors.map((color) => (
              <span
                key={color}
                className="rounded-full bg-[#26272c] px-3 py-1 text-[11px] text-[#c6c7cb]"
              >
                {color}
              </span>
            ))}
          </div>
          <TextList items={analysis.color_analysis.observations} />
        </AnalysisSection>

        <AnalysisSection icon={<Lightbulb size={17} />} title="最终建议">
          <div className="mb-5 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[#777982]">
                主要优点
              </p>
              <TextList items={analysis.overall_review.strengths} />
            </div>
            <div>
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[#777982]">
                可改进处
              </p>
              <TextList items={analysis.overall_review.weaknesses} />
            </div>
          </div>
          <Suggestions items={analysis.overall_review.final_advice} />
        </AnalysisSection>
      </div>

      <p className="mt-4 text-[11px] leading-5 text-[#6f7179]">
        AI 点评属于基于当前图像的主观解释；像素指标与 EXIF 数据在下方独立列出。
      </p>
    </section>
  )
}

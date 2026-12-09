import { Maximize, Minus, Plus, RotateCcw } from 'lucide-react'
import { useMemo, useState, type PointerEvent } from 'react'
import { useCanvasPreview } from '../hooks/useCanvasPreview'
import type { UploadedImage } from '../hooks/useImageUpload'
import type { PreviewAdjustments } from '../services/imageRenderer'
import type { LightroomParameterRecommendation } from '../types/recommendations'

interface Props {
  image: UploadedImage | null
  parameters: Pick<LightroomParameterRecommendation, 'parameter_id' | 'current_value' | 'original_value'>[]
  onRestore: () => void
}

const controlClass = 'pm-button-secondary min-h-10 px-3 py-2 text-xs'
const planeClass = 'relative min-h-0 min-w-0 overflow-hidden'
const canvasClass = 'absolute inset-0 h-full w-full object-contain'

export function BeforeAfterPreview({ image, parameters, onRestore }: Props) {
  const [mode, setMode] = useState<'split' | 'side'>('split')
  const [position, setPosition] = useState(50)
  const [zoom, setZoom] = useState(100)
  const adjustments = useMemo(() => {
    const values: PreviewAdjustments = {}
    for (const parameter of parameters) {
      values[parameter.parameter_id] = parameter.current_value - parameter.original_value
    }
    return values
  }, [parameters])
  const { originalRef, editedRef, status } = useCanvasPreview(image, adjustments)
  const split = mode === 'split'
  const hasEdits = Object.values(adjustments).some((value) => value !== 0)

  function moveDivider(event: PointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect()
    const percent = (event.clientX - bounds.left) / bounds.width * 100
    setPosition(Math.max(0, Math.min(100, Math.round(percent))))
  }

  if (!image) {
    return <p className="grid min-h-40 place-items-center p-4 text-xs text-muted">Upload a photo to preview edits.</p>
  }

  const imageStyle = { transform: `scale(${zoom / 100})` }
  const labelClass = 'pointer-events-none absolute top-2 rounded bg-black/75 px-2 py-1 text-xs text-white'

  return (
    <div className="p-3 sm:p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Comparison mode">
          <button type="button" className={controlClass} aria-pressed={split} onClick={() => setMode('split')}>Split</button>
          <button type="button" className={controlClass} aria-pressed={!split} onClick={() => setMode('side')}>Side by side</button>
        </div>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Preview controls">
          <button type="button" className={controlClass} aria-label="Zoom out" disabled={zoom <= 50} onClick={() => setZoom(zoom - 25)}><Minus size={15} /></button>
          <output className="min-w-10 text-center text-xs text-muted" aria-label="Zoom">{zoom}%</output>
          <button type="button" className={controlClass} aria-label="Zoom in" disabled={zoom >= 300} onClick={() => setZoom(zoom + 25)}><Plus size={15} /></button>
          <button type="button" className={controlClass} onClick={() => setZoom(100)}><Maximize size={14} /> Fit</button>
          <button type="button" className={controlClass} disabled={!hasEdits} onClick={onRestore}><RotateCcw size={14} /> Restore original</button>
        </div>
      </div>

      <div className={`relative grid h-[clamp(15rem,50vw,34rem)] overflow-hidden rounded-lg bg-[#0b0c0e] ${split ? 'grid-cols-1' : 'grid-cols-2 gap-px'}`}>
        <div className={`${planeClass} ${split ? 'col-start-1 row-start-1' : ''}`}
          style={split ? { clipPath: `inset(0 ${100 - position}% 0 0)` } : undefined}>
          <canvas ref={originalRef} className={canvasClass} style={imageStyle} role="img" aria-label="Original preview" />
          <span className={`${labelClass} left-2`}>Original</span>
        </div>
        <div className={`${planeClass} ${split ? 'col-start-1 row-start-1' : ''}`}
          style={split ? { clipPath: `inset(0 0 0 ${position}%)` } : undefined}>
          <canvas ref={editedRef} className={canvasClass} style={imageStyle} role="img" aria-label="Edited preview" />
          <span className={`${labelClass} right-2`}>Edited</span>
        </div>
        {split && (
          <div
            className="absolute inset-0 touch-pan-y cursor-ew-resize"
            onPointerDown={(event) => {
              if (!event.isPrimary || event.button !== 0) return
              event.currentTarget.setPointerCapture(event.pointerId)
              moveDivider(event)
            }}
            onPointerMove={(event) => {
              if (event.currentTarget.hasPointerCapture(event.pointerId)) moveDivider(event)
            }}
          >
            <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-px bg-white" style={{ left: `${position}%` }}>
              <span className="absolute top-1/2 grid size-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white bg-[#25262b] text-sm text-white">↔</span>
            </div>
            <input
              type="range"
              className="sr-only focus:not-sr-only focus:absolute focus:bottom-2 focus:left-[10%] focus:w-[80%]"
              aria-label="Before and after divider"
              min={0}
              max={100}
              value={position}
              onPointerDown={(event) => event.stopPropagation()}
              onChange={(event) => setPosition(Number(event.currentTarget.value))}
            />
          </div>
        )}
        {status !== 'ready' && (
          <p role="status" className="absolute inset-0 grid place-items-center bg-[#0b0c0e] text-xs text-muted">
            {status === 'loading' ? 'Preparing preview…' : 'Preview could not be rendered. Try another image.'}
          </p>
        )}
      </div>
    </div>
  )
}

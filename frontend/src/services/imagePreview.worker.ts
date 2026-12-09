import { renderPreview, type PreviewAdjustments, type PreviewPixels } from './imageRenderer'

let source: PreviewPixels | undefined

self.onmessage = ({ data }: MessageEvent<
  { source: PreviewPixels } | { revision: number; adjustments: PreviewAdjustments }
>) => {
  if ('source' in data) {
    source = data.source
    return
  }
  if (!source) return
  try {
    const pixels = renderPreview(source, data.adjustments)
    self.postMessage({ revision: data.revision, pixels }, { transfer: [pixels.data.buffer] })
  } catch {
    self.postMessage({ revision: data.revision, error: 'render_failed' })
  }
}

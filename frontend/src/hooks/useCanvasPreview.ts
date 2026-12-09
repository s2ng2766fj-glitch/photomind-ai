import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { UploadedImage } from './useImageUpload'
import { renderPreview, type PreviewAdjustments, type PreviewPixels } from '../services/imageRenderer'

function draw(canvas: HTMLCanvasElement, pixels: PreviewPixels) {
  canvas.width = pixels.width
  canvas.height = pixels.height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas is unavailable')
  context.putImageData(new ImageData(pixels.data, pixels.width, pixels.height), 0, 0)
}

async function readPixels(image: UploadedImage, maxEdge: number): Promise<PreviewPixels> {
  const scale = Math.min(1, maxEdge / Math.max(image.width, image.height))
  const width = Math.max(1, Math.round(image.width * scale))
  const height = Math.max(1, Math.round(image.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height

  try {
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Canvas is unavailable')
    const bitmap = typeof createImageBitmap === 'function' ? await createImageBitmap(image.file, {
      imageOrientation: 'from-image', resizeWidth: width, resizeHeight: height, resizeQuality: 'high',
    }).catch(() => null) : null
    if (bitmap) {
      try {
        context.drawImage(bitmap, 0, 0, width, height)
      } finally {
        bitmap.close()
      }
    } else {
      const element = new Image()
      try {
        element.src = image.previewUrl
        if (typeof element.decode === 'function') {
          await element.decode()
        } else if (!element.complete) {
          await new Promise<void>((resolve, reject) => {
            element.onload = () => resolve()
            element.onerror = () => reject(new Error('Unable to decode image'))
          })
        }
        context.drawImage(element, 0, 0, width, height)
      } finally {
        element.removeAttribute('src')
      }
    }
    return context.getImageData(0, 0, width, height)
  } finally {
    canvas.width = canvas.height = 0
  }
}

export function useCanvasPreview(image: UploadedImage | null, adjustments: PreviewAdjustments) {
  const originalRef = useRef<HTMLCanvasElement>(null)
  const editedRef = useRef<HTMLCanvasElement>(null)
  const submitRef = useRef<(() => void) | null>(null)
  const latestAdjustments = useRef(adjustments)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')

  useEffect(() => {
    if (!image) return
    const original = originalRef.current
    const edited = editedRef.current
    if (!original || !edited) return

    let active = true
    let source: PreviewPixels | undefined
    let worker: Worker | undefined
    let frame: number | undefined
    let busy = false
    let revision = 0
    let renderedRevision = -1

    const fallbackToMainThread = () => {
      worker?.terminate()
      worker = undefined
      busy = false
      const pixels = source
      if (!active) return
      if (!pixels) {
        void prepare(640)
        return
      }
      try {
        draw(edited, renderPreview(pixels, latestAdjustments.current))
        renderedRevision = revision
        setStatus('ready')
      } catch {
        setStatus('error')
      }
    }

    const schedule = () => {
      if (!active || !source || busy || frame !== undefined || renderedRevision === revision) return
      frame = requestAnimationFrame(() => {
        frame = undefined
        if (!source) return
        const values = latestAdjustments.current
        if (worker) {
          busy = true
          try {
            worker.postMessage({ revision, adjustments: values })
          } catch {
            fallbackToMainThread()
          }
        } else {
          try {
            draw(edited, renderPreview(source, values))
            renderedRevision = revision
            setStatus('ready')
          } catch {
            setStatus('error')
          }
        }
      })
    }

    submitRef.current = () => {
      revision += 1
      schedule()
    }

    const prepare = async (maxEdge: number) => {
      try {
        const pixels = await readPixels(image, maxEdge)
        if (!active || (maxEdge === 1280 && !worker)) return
        source = pixels
        draw(original, pixels)
        draw(edited, pixels)
        try {
          worker?.postMessage({ source: pixels })
        } catch {
          fallbackToMainThread()
        }
        schedule()
      } catch {
        if (active && (maxEdge !== 1280 || worker)) setStatus('error')
      }
    }

    try {
      worker = new Worker(new URL('../services/imagePreview.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = ({ data }: MessageEvent<{ revision: number; pixels: PreviewPixels }>) => {
        busy = false
        if (!active) return
        try {
          if (!data || !Number.isInteger(data.revision) || !data.pixels
            || !(data.pixels.data instanceof Uint8ClampedArray)
            || data.pixels.width <= 0 || data.pixels.height <= 0
            || data.pixels.data.length !== data.pixels.width * data.pixels.height * 4) {
            fallbackToMainThread()
          } else if (data.revision === revision) {
            draw(edited, data.pixels)
            renderedRevision = revision
            setStatus('ready')
          }
        } catch {
          fallbackToMainThread()
        }
        schedule()
      }
      worker.onmessageerror = () => {
        if (!active) return
        fallbackToMainThread()
        schedule()
      }
      worker.onerror = (event) => {
        event.preventDefault()
        fallbackToMainThread()
        schedule()
      }
    } catch {
      // Web Worker construction can fail in restricted browser environments.
    }

    void prepare(worker ? 1280 : 640)

    return () => {
      active = false
      submitRef.current = null
      if (frame !== undefined) cancelAnimationFrame(frame)
      worker?.terminate()
      worker = undefined
      source = undefined
      original.width = original.height = edited.width = edited.height = 0
    }
  }, [image])

  useLayoutEffect(() => {
    latestAdjustments.current = adjustments
    submitRef.current?.()
  }, [adjustments])

  return { originalRef, editedRef, status }
}

import type { LightroomParameterId } from '../types/recommendations'

export type PreviewAdjustments = Partial<Record<LightroomParameterId, number>>

export interface PreviewPixels {
  width: number
  height: number
  data: Uint8ClampedArray<ArrayBuffer>
}

const luminance = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b
const clamp = (value: number) => Math.min(1, Math.max(0, value))
const smooth = (value: number) => {
  const x = clamp(value)
  return x * x * (3 - 2 * x)
}
const toLinear = (x: number) => x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
const toSrgb = (x: number) => x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055
const linearLevels = Float32Array.from({ length: 256 }, (_, value) => toLinear(value / 255))

function neighborMean(
  levels: Float32Array, index: number, x: number, y: number,
  width: number, height: number, radius: number, alpha: Uint8ClampedArray | null,
) {
  const left = Math.max(0, x - radius)
  const right = Math.min(width - 1, x + radius)
  const top = Math.max(0, y - radius)
  const bottom = Math.min(height - 1, y + radius)
  const a = index - x + left
  const b = index - x + right
  const c = top * width + x
  const d = bottom * width + x
  if (!alpha) return (levels[a] + levels[b] + levels[c] + levels[d]) * 0.25
  const center = levels[index]
  return center + ((levels[a] - center) * alpha[a * 4 + 3]
    + (levels[b] - center) * alpha[b * 4 + 3]
    + (levels[c] - center) * alpha[c * 4 + 3]
    + (levels[d] - center) * alpha[d * 4 + 3]) / 1020
}

export function renderPreview(source: PreviewPixels, adjustments: PreviewAdjustments): PreviewPixels {
  const { width, height, data } = source
  const output = new Uint8ClampedArray(data)
  if (Object.values(adjustments).every((value) => value === 0)) {
    return { width, height, data: output }
  }

  const {
    exposure = 0, contrast = 0, highlights = 0, shadows = 0, whites = 0, blacks = 0,
    temperature_shift: temperature = 0, tint = 0, vibrance = 0, saturation = 0,
    texture = 0, clarity = 0, dehaze = 0, sharpening = 0, noise_reduction: noise = 0,
  } = adjustments

  const exposureTable = Float32Array.from(linearLevels, (value) => toSrgb(value * 2 ** exposure))
  const useDetail = Boolean(texture || clarity || sharpening || noise)
  const levels = useDetail ? new Float32Array(width * height) : null
  if (levels) {
    for (let i = 0; i < levels.length; i++) {
      const offset = i * 4
      levels[i] = luminance(data[offset], data[offset + 1], data[offset + 2]) / 255
    }
  }
  const alpha = levels && data.some((value, index) => (index & 3) === 3 && value !== 255) ? data : null
  const textureRadius = Math.max(2, Math.round(Math.max(width, height) / 360))
  const clarityRadius = textureRadius * 3

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const offset = i * 4
      if (data[offset + 3] === 0) continue
      let red = exposureTable[data[offset]]
      let green = exposureTable[data[offset + 1]]
      let blue = exposureTable[data[offset + 2]]
      const level = clamp(luminance(red, green, blue))
      const highlightWeight = smooth((level - 0.45) / 0.55)
      const shadowWeight = smooth((0.58 - level) / 0.58)
      const whiteWeight = smooth((level - 0.72) / 0.28)
      const blackWeight = smooth((0.27 - level) / 0.27)
      const midtone = 4 * level * (1 - level)
      let tone = contrast * (level - 0.5) * midtone * 0.006
        + highlights * highlightWeight * 0.0018 + shadows * shadowWeight * 0.0018
        + whites * whiteWeight * 0.0022 + blacks * blackWeight * 0.0022
        + dehaze * (level - 0.67) * 0.0025

      if (levels) {
        const fine = levels[i] - neighborMean(levels, i, x, y, width, height, 1, alpha)
        const small = levels[i] - neighborMean(levels, i, x, y, width, height, textureRadius, alpha)
        const broad = levels[i] - neighborMean(levels, i, x, y, width, height, clarityRadius, alpha)
        const noiseWeight = 1 - smooth(Math.abs(fine) / 0.14)
        const edgeWeight = smooth(Math.abs(fine) / 0.04)
        tone += Math.max(-0.18, Math.min(0.18,
          -noise * fine * noiseWeight * 0.009
          + sharpening * fine * edgeWeight * 0.003 * (1 - noise * noiseWeight * 0.008)
          + texture * small * 0.004 + clarity * broad * midtone * 0.004,
        ))
      }

      red += tone + temperature * 0.0015 + tint * 0.0005
      green += tone - tint * 0.001
      blue += tone - temperature * 0.0015 + tint * 0.0005
      const gray = luminance(red, green, blue)
      const chroma = Math.max(red, green, blue) - Math.min(red, green, blue)
      const factor = Math.max(0, 1 + saturation * 0.01 + vibrance * (1 - smooth(chroma)) * 0.008)
      output[offset] = (gray + (red - gray) * factor) * 255
      output[offset + 1] = (gray + (green - gray) * factor) * 255
      output[offset + 2] = (gray + (blue - gray) * factor) * 255
    }
  }

  return { width, height, data: output }
}

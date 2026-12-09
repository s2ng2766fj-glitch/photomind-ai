import type { LightroomParameterId } from '../types/recommendations'

// Slider defaults for local editing before the recommendation API returns its schema.
type SliderDefinition = [id: LightroomParameterId, label: string, min?: number, max?: number, step?: number]
export const manualGroups: { name: string; sliders: SliderDefinition[] }[] = [
  { name: 'Basic', sliders: [
    ['exposure', 'Exposure', -5, 5, 0.05], ['contrast', 'Contrast'],
    ['highlights', 'Highlights'], ['shadows', 'Shadows'], ['whites', 'Whites'], ['blacks', 'Blacks'],
  ] },
  { name: 'Color', sliders: [
    ['temperature_shift', 'Temperature'], ['tint', 'Tint'], ['vibrance', 'Vibrance'], ['saturation', 'Saturation'],
  ] },
  { name: 'Presence', sliders: [['texture', 'Texture'], ['clarity', 'Clarity'], ['dehaze', 'Dehaze']] },
  { name: 'Detail', sliders: [['sharpening', 'Sharpening', 0, 150], ['noise_reduction', 'Noise Reduction', 0, 100]] },
]

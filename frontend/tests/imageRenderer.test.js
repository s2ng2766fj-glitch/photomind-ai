import test from 'node:test'
import assert from 'node:assert/strict'
import { renderPreview } from '../src/services/imageRenderer.ts'

function sample() {
  const data = new Uint8ClampedArray(16 * 16 * 4)
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const i = (y * 16 + x) * 4
      const value = x < 8 ? 55 + y * 3 : 165 + y * 4
      data[i] = value
      data[i + 1] = value + (x % 3) * 12
      data[i + 2] = value - (x % 4) * 7
      data[i + 3] = 255
    }
  }
  return { width: 16, height: 16, data }
}

const ids = [
  'exposure', 'contrast', 'highlights', 'shadows', 'whites', 'blacks',
  'temperature_shift', 'tint', 'vibrance', 'saturation', 'texture', 'clarity',
  'dehaze', 'sharpening', 'noise_reduction',
]

test('zero adjustments preserve every source pixel', () => {
  const original = sample()
  const result = renderPreview(original, Object.fromEntries(ids.map((id) => [id, 0])))
  assert.deepEqual(result.data, original.data)
  assert.notEqual(result.data.buffer, original.data.buffer)
})

for (const id of ids) {
  test(`${id} changes actual pixels and preserves source`, () => {
    const original = sample()
    const before = new Uint8ClampedArray(original.data)
    const amount = id === 'exposure' ? 1 : id === 'sharpening' || id === 'noise_reduction' ? 60 : 50
    const result = renderPreview(original, { [id]: amount })
    assert.notDeepEqual(result.data, before)
    assert.deepEqual(original.data, before)
    const changed = result.data.filter((value, index) => value !== before[index]).length
    assert.ok(changed > 0)
  })
}

test('multiple parameters are always recalculated from the original pixels', () => {
  const original = sample()
  const first = renderPreview(original, { exposure: 0.8, temperature_shift: 20, clarity: 30 })
  const repeated = renderPreview(original, { exposure: 0.8, temperature_shift: 20, clarity: 30 })
  assert.deepEqual(first.data, repeated.data)
  const accumulated = renderPreview(first, { exposure: 0.8, temperature_shift: 20, clarity: 30 })
  assert.notDeepEqual(accumulated.data, first.data)
  assert.notDeepEqual(original.data, first.data)
})

// Run with Vite and FastAPI listening locally. Point PLAYWRIGHT_MODULE at a local Playwright installation.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { setTimeout } from 'node:timers/promises'
import { resolve } from 'node:path'

const require = createRequire(import.meta.url)
const { chromium, webkit, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const url = process.env.STUDIO_URL || 'http://127.0.0.1:5178/#/studio'
const fixture = (file) => resolve(process.env.PREVIEW_FIXTURES, file)

async function verify(engine, mode) {
  const browser = await engine.launch()
  const mobile = mode === 'touch' || mode === 'touch-drag'
  const fallback = mode === 'fallback' || mode === 'worker-error'
  const page = await browser.newPage(mobile ? devices['iPhone 13'] : { viewport: { width: 1440, height: 900 } })
  const consoleErrors = []
  const networkErrors = []
  const abortedRequests = []
  page.on('pageerror', (error) => consoleErrors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()) })
  page.on('requestfailed', (request) => {
    const failure = `${request.method()} ${request.url()}: ${request.failure()?.errorText}`
    if (['net::ERR_ABORTED', 'cancelled'].includes(request.failure()?.errorText)) abortedRequests.push(failure)
    else networkErrors.push(failure)
  })
  page.on('response', (response) => { if (response.status() >= 400) networkErrors.push(`${response.status()} ${response.url()}`) })
  await page.addInitScript(({ mode }) => {
    const stats = { workers: 0, terminated: 0, closed: 0, revoked: 0, hold: false, release: null, writes: 0, intervals: [], injected: false }
    window.previewTest = stats
    if (mode === 'image-fallback') {
      window.createImageBitmap = undefined
      HTMLImageElement.prototype.decode = undefined
    }
    const WorkerType = window.Worker
    window.Worker = class extends WorkerType {
      constructor(...args) {
        if (mode === 'fallback') throw new Error('Workers disabled during test')
        if (mode === 'worker-error') {
          args[0] = new URL('data:text/javascript,throw new Error("test worker startup failure")')
        }
        super(...args)
        stats.workers++
      }
      set onmessage(handler) {
        super.onmessage = (event) => {
          if (mode === 'worker-invalid-message' && !stats.injected) {
            stats.injected = true
            handler({ data: { revision: event.data.revision, pixels: { width: 1, height: 1, data: new Uint8ClampedArray([1]) } } })
            return
          }
          if (stats.hold) {
            stats.hold = false
            stats.release = () => handler(event)
          } else handler(event)
        }
      }
      postMessage(message, ...args) {
        if (message?.revision !== undefined && mode === 'worker-message-error' && !stats.injected) {
          stats.injected = true
          queueMicrotask(() => this.onmessageerror?.(new MessageEvent('messageerror')))
          return
        }
        return super.postMessage(message, ...args)
      }
      terminate() { stats.terminated++; super.terminate() }
    }
    const put = CanvasRenderingContext2D.prototype.putImageData
    CanvasRenderingContext2D.prototype.putImageData = function (...args) {
      if (this.canvas.getAttribute('aria-label') === 'Edited preview') stats.writes++
      return put.apply(this, args)
    }
    if (window.ImageBitmap) {
      const close = ImageBitmap.prototype.close
      ImageBitmap.prototype.close = function () { stats.closed++; return close.call(this) }
    }
    const revoke = URL.revokeObjectURL
    URL.revokeObjectURL = function (value) { stats.revoked++; return revoke.call(this, value) }
    let previous = performance.now()
    const timer = () => {
      const now = performance.now()
      stats.intervals.push(now - previous)
      previous = now
      requestAnimationFrame(timer)
    }
    requestAnimationFrame(timer)
  }, { mode })

  const canvas = (label) => page.getByRole('img', { name: label + ' preview' })
  const pixels = (label) => canvas(label).evaluate((node) => node.toDataURL())
  const load = async (name, size) => {
    await page.locator('input[type=file]').setInputFiles(fixture(name))
    await page.waitForFunction((size) => document.querySelector('[aria-label="Original preview"]')?.width === size, size)
  }
  const adjust = (name, value) => page.getByRole('slider', { name, exact: true }).fill(String(value))
  const untilSame = async (same) => {
    await page.waitForFunction((same) => {
      const a = document.querySelector('[aria-label="Original preview"]')
      const b = document.querySelector('[aria-label="Edited preview"]')
      return (a.toDataURL() === b.toDataURL()) === same
    }, same)
  }
  try {
    await page.goto(url)
    const sourceName = mode === 'image-fallback' ? 'sample.jpg' : 'sample.png'
    await load(sourceName, 384)
    const viewport = page.viewportSize()
    const previewBox = await canvas('Original').boundingBox()
    assert.ok(previewBox && previewBox.width > 0 && previewBox.height > 0)
    if (mobile) assert.ok(previewBox.x >= 0 && previewBox.x + previewBox.width <= viewport.width + 1)
    await untilSame(true)
    const source = await pixels('Original')
    await adjust('Exposure', 0.8)
    await untilSame(false)
    const first = await pixels('Edited')
    await adjust('Exposure', -0.8)
    await page.waitForFunction((first) => document.querySelector('[aria-label="Edited preview"]').toDataURL() !== first, first)
    await adjust('Exposure', 0.8)
    await page.waitForFunction((first) => document.querySelector('[aria-label="Edited preview"]').toDataURL() === first, first)
    assert.equal(await pixels('Original'), source)

    if (mode === 'worker') {
      await page.evaluate(() => { window.previewTest.hold = true })
      await adjust('Exposure', 1.5)
      await page.waitForFunction(() => window.previewTest.release)
      await adjust('Exposure', -1.5)
      const writes = await page.evaluate(() => window.previewTest.writes)
      await page.evaluate(() => {
        window.previewTest.release()
        if (window.previewTest.writes !== 3 && false) throw new Error('unused')
      })
      await page.waitForFunction((writes) => window.previewTest.writes > writes, writes)
      assert.equal(await page.evaluate(() => window.previewTest.writes), writes + 1)
    }

    if (mode === 'worker' || fallback) {
      const parameters = [
        'Exposure', 'Contrast', 'Highlights', 'Shadows', 'Whites', 'Blacks',
        'Temperature', 'Tint', 'Vibrance', 'Saturation', 'Texture', 'Clarity', 'Dehaze',
        'Sharpening', 'Noise Reduction',
      ]
      for (const [name, value] of [
        ['Highlights', -65], ['Shadows', 58], ['Contrast', 42], ['Whites', 45], ['Blacks', -38],
        ['Temperature', 30], ['Tint', -35], ['Vibrance', 55], ['Saturation', -32],
        ['Texture', 60], ['Clarity', 54], ['Dehaze', 48], ['Sharpening', 48], ['Noise Reduction', 32],
      ]) {
        for (const parameter of parameters) await adjust(parameter, 0)
        await untilSame(true)
        const previous = await pixels('Edited')
        console.log(`${mode}: checking ${name}`)
        await adjust(name, value)
        await page.waitForFunction((previous) =>
          document.querySelector('[aria-label="Edited preview"]').toDataURL() !== previous,
        previous)
      }
    }
    if (mobile) {
      const before = await pixels('Edited')
      await adjust('Exposure', -0.5)
      await page.waitForFunction((before) => document.querySelector('[aria-label="Edited preview"]').toDataURL() !== before, before)
    }

    const divider = page.getByRole('slider', { name: 'Before and after divider' })
    const handle = divider.locator('..')
    await handle.scrollIntoViewIfNeeded()
    const target = await handle.boundingBox()
    assert.ok(target)
    if (mode === 'touch-drag') {
      const cdp = await page.context().newCDPSession(page)
      const y = Math.round(target.y + target.height / 2)
      const point = (ratio) => ({ x: Math.round(target.x + target.width * ratio), y })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(0.5)] })
      for (const ratio of [0.57, 0.63, 0.72]) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point(ratio)] })
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    } else if (mobile) {
      await page.touchscreen.tap(target.x + target.width * 0.72, target.y + target.height / 2)
    } else {
      await page.mouse.move(target.x + target.width * 0.5, target.y + target.height / 2)
      await page.mouse.down()
      await page.mouse.move(target.x + target.width * 0.72, target.y + target.height / 2, { steps: 6 })
      await page.mouse.up()
    }
    await page.waitForFunction(() => Math.abs(Number(document.querySelector('[aria-label="Before and after divider"]').value) - 72) <= 2)
    await page.getByRole('button', { name: 'Side by side' }).click()
    assert.equal(await page.getByRole('button', { name: 'Side by side' }).getAttribute('aria-pressed'), 'true')
    const [a, b] = await Promise.all([canvas('Original').boundingBox(), canvas('Edited').boundingBox()])
    assert.ok(a && b && a.x < b.x && Math.abs(a.width - b.width) <= 1 && Math.abs(a.height - b.height) <= 1)
    await page.getByRole('button', { name: 'Zoom in' }).click()
    assert.equal(await canvas('Original').evaluate((node) => node.style.transform), 'scale(1.25)')
    assert.equal(await canvas('Edited').evaluate((node) => node.style.transform), 'scale(1.25)')
    await page.getByRole('button', { name: 'Zoom out' }).click()
    await page.getByRole('button', { name: 'Fit', exact: true }).click()
    assert.equal(await canvas('Edited').evaluate((node) => node.style.transform), 'scale(1)')
    await page.getByRole('button', { name: 'Restore original' }).click()
    await untilSame(true)

    if (mode === 'worker') {
      await page.getByRole('button', { name: 'Generate rule suggestions' }).click()
      const apply = page.getByRole('button', { name: 'Apply all suggestions' })
      await apply.click()
      await untilSame(false)
      await page.getByRole('button', { name: 'Reset all', exact: true }).click()
      await untilSame(true)
    }

    await page.evaluate(() => {
      window.oldPreview = document.querySelector('[aria-label="Edited preview"]')
    })
    await load('second.png', 256)
    await untilSame(true)
    assert.notEqual(await pixels('Original'), source)
    assert.equal(await page.evaluate(() => window.oldPreview.width), 0)
    assert.equal(await page.getByRole('slider', { name: 'Exposure', exact: true }).inputValue(), '0')
    const stats = await page.evaluate(() => window.previewTest)
    assert.ok(stats.revoked >= 1)
    if (mode !== 'fallback') assert.ok(stats.workers >= 2 && stats.terminated >= 1)
    if (!mobile && mode !== 'image-fallback') assert.ok(stats.closed >= 2)

    await load('sample.webp', 384)
    await untilSame(true)
    await load('sample.jpg', 384)
    await untilSame(true)
    if (mode === 'worker') {
      await page.locator('input[type=file]').setInputFiles(fixture('broken.png'))
      await page.getByRole('alert').filter({ hasText: 'This image could not be opened.' }).waitFor()
      await load('sample.png', 384)
      await untilSame(true)
    }

    if (!mobile) {
      const started = Date.now()
      await load('large.jpg', fallback ? 640 : 1280)
      const loadMs = Date.now() - started
      await page.evaluate(() => { window.previewTest.intervals = [] })
      for (let i = 0; i < 16; i++) await adjust('Clarity', i % 2 === 0 ? 60 : -60)
      await untilSame(false)
      await setTimeout(150)
      const maxFrameMs = await page.evaluate(() => Math.round(Math.max(...window.previewTest.intervals)))
      for (let exchange = 0; exchange < 3; exchange++) {
        await load('second.png', 256)
        await load('large.jpg', fallback ? 640 : 1280)
      }
      await page.getByRole('button', { name: 'Remove image' }).click()
      assert.equal(await canvas('Edited').count(), 0)
      const finalStats = await page.evaluate(() => window.previewTest)
      assert.equal(finalStats.workers, finalStats.terminated)
      assert.ok(finalStats.revoked >= 9)
      if (mode !== 'image-fallback') assert.ok(finalStats.closed >= 9)
      console.log({ mode, loadMs, maxFrameMs, bitmapsClosed: finalStats.closed })
    }

    assert.deepEqual(consoleErrors, [], `browser console errors in ${mode}`)
    assert.deepEqual(networkErrors, [], `browser network errors in ${mode}`)
    console.log({ mode, consoleErrors, networkErrors, abortedRequests, workers: stats.workers, terminated: stats.terminated })
    console.log(mode, 'passed')
  } finally {
    await browser.close()
  }
}

await verify(chromium, 'worker')
await verify(chromium, 'fallback')
await verify(chromium, 'worker-error')
await verify(chromium, 'worker-message-error')
await verify(chromium, 'worker-invalid-message')
await verify(chromium, 'image-fallback')
await verify(chromium, 'touch-drag')
await verify(webkit, 'touch')

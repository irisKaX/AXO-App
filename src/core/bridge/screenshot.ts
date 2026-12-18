import type { BridgeMessage, ScreenshotMode, ScreenshotRegion as Region } from '../../../extension/protocol.js'
import { post } from './bridge'

export type { ScreenshotMode }
type ScreenshotEvent = Extract<BridgeMessage, { type: `AXO_SCREENSHOT_${string}` }>

let nextId = 0

export function takeScreenshot(port: chrome.runtime.Port, mode: ScreenshotMode, selector: string,
  signal: AbortSignal, onStatus: (message: string) => void, options: { hideFixed?: boolean; countdown?: boolean } = {}) {
  const id = ++nextId
  return new Promise<{ file: Blob; width: number; height: number; scaled?: boolean }>((resolve, reject) => {
    signal.throwIfAborted()
    // Long pages can fit in CSS pixels but exceed the canvas budget at Retina resolution.
    const image = screenshotImage({ fit: mode === 'full' })
    let queue = Promise.resolve()
    let settled = false

    function cleanup() {
      settled = true
      clearTimeout(timer)
      clearInterval(keepAlive)
      port.onMessage.removeListener(onMessage)
      port.onDisconnect.removeListener(disconnect)
      signal.removeEventListener('abort', cancel)
      image.dispose()
    }

    function fail(error: unknown) {
      if (settled) return
      cleanup()
      reject(error)
    }

    function cancel() {
      try { post(port, { type: 'AXO_SCREENSHOT_CANCEL' }) } catch { /* Port already closed. */ }
      fail(new Error('Snímání bylo zrušeno.'))
    }

    function disconnect() {
      fail(new Error('Data Bridge se odpojil.'))
    }

    async function complete() {
      const result = await image.complete()
      if (settled || !result) return
      cleanup()
      resolve(result)
    }

    function onMessage(message: ScreenshotEvent) {
      if (message.id !== id || settled) return
      if (message.type === 'AXO_SCREENSHOT_STATUS') onStatus(message.message)
      if (message.type === 'AXO_SCREENSHOT_ERROR') fail(new Error(message.error))
      if (message.type === 'AXO_SCREENSHOT_FRAME') {
        queue = queue.then(() => image.addFrame(message.png, message.region)).catch((error) => {
          try { post(port, { type: 'AXO_SCREENSHOT_CANCEL' }) } catch { /* Port already closed. */ }
          fail(error)
        })
      }
      if (message.type === 'AXO_SCREENSHOT_DONE') void queue.then(complete).catch(fail)
    }

    const timer = window.setTimeout(cancel, 125000)
    const keepAlive = window.setInterval(() => {
      // The AXO tab is in the background while the selection is on the page.
      try { post(port, { type: 'AXO_SCREENSHOT_PING' }) } catch { disconnect() }
    }, 10000)
    port.onMessage.addListener(onMessage)
    port.onDisconnect.addListener(disconnect)
    signal.addEventListener('abort', cancel, { once: true })
    try {
      post(port, { type: 'AXO_SCREENSHOT', id, mode, selector, ...options })
    } catch {
      disconnect()
    }
  })
}

// One bounded PNG per screenshot or responsive width. Decoding and painting
// run in arrival order, and cancellation releases the backing canvas.
/** `fit` (#86): compose a page larger than the canvas limit at a reduced resolution instead of refusing it. */
export function screenshotImage({ fit = false } = {}) {
  let closed = false
  let factor = 1
  let canvas: HTMLCanvasElement | undefined
  let viewport: { file: Blob; width: number; height: number } | undefined
  async function addFrame(png: string, region?: Region) {
    if (closed) return
    const file = await (await fetch(png)).blob()
    const bitmap = await createImageBitmap(file)
    try {
      if (closed) return
      if (!region) {
        viewport = { file, width: bitmap.width, height: bitmap.height }
        return
      }
      const scaleX = bitmap.width / region.viewportWidth
      const scaleY = bitmap.height / region.viewportHeight
      if (!canvas && fit) {
        const [w, h] = [region.width * scaleX, region.height * scaleY]
        factor = Math.min(1, 16384 / w, 16384 / h, Math.sqrt(32_000_000 / (w * h)))
        // Rounding both dimensions up can put the fitted canvas back over the limit.
        if (Math.round(w * factor) * Math.round(h * factor) > 32_000_000) {
          factor = Math.min(Math.floor(w * factor) / w, Math.floor(h * factor) / h)
        }
      }
      const pixelX = (value: number) => Math.round(value * scaleX * factor)
      const pixelY = (value: number) => Math.round(value * scaleY * factor)
      const sourceX = (value: number) => Math.round(value * scaleX)
      const sourceY = (value: number) => Math.round(value * scaleY)
      if (canvas && (pixelX(region.width) !== canvas.width || pixelY(region.height) !== canvas.height)) {
        throw new Error('Měřítko snímku se během snímání změnilo.')
      }
      if (!canvas) {
        const width = pixelX(region.width)
        const height = pixelY(region.height)
        if (width < 1 || height < 1 || width > 16384 || height > 16384 || width * height > 32_000_000) {
          throw new Error('Výsledný snímek je příliš velký.')
        }
        canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
      }
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Snímek se nepodařilo sestavit.')
      const x = pixelX(region.x)
      const y = pixelY(region.y)
      context.drawImage(bitmap,
        sourceX(region.sourceX), sourceY(region.sourceY), sourceX(region.clipWidth), sourceY(region.clipHeight),
        x, y, pixelX(region.x + region.clipWidth) - x, pixelY(region.y + region.clipHeight) - y,
      )
    } finally {
      bitmap.close()
    }
  }
  async function complete() {
    if (closed) return
    if (viewport) return viewport
    if (!canvas) throw new Error('Rozšíření nevrátilo žádný snímek.')
    const result = canvas
    const { width, height } = result
    const file = await new Promise<Blob | null>((done) => result.toBlob(done, 'image/png'))
    if (!file) throw new Error('Snímek se nepodařilo uložit.')
    if (closed) return
    return { file, width, height, scaled: factor < 1 }
  }
  function dispose() {
    closed = true
    if (canvas) canvas.width = canvas.height = 0
  }
  return { addFrame, complete, dispose }
}

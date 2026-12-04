export type ScreenshotMode = 'full' | 'viewport' | 'element' | 'area'

type Region = {
  width: number
  height: number
  viewportWidth: number
  viewportHeight: number
  sourceX: number
  sourceY: number
  x: number
  y: number
  clipWidth: number
  clipHeight: number
}

type ScreenshotEvent =
  | { type: 'AXO_SCREENSHOT_STATUS'; id: number; message: string }
  | { type: 'AXO_SCREENSHOT_FRAME'; id: number; png: string; region?: Region }
  | { type: 'AXO_SCREENSHOT_DONE'; id: number }
  | { type: 'AXO_SCREENSHOT_ERROR'; id: number; error: string }

let nextId = 0

export function takeScreenshot(port: chrome.runtime.Port, mode: ScreenshotMode, selector: string,
  signal: AbortSignal, onStatus: (message: string) => void) {
  const id = ++nextId
  return new Promise<{ file: Blob; width: number; height: number }>((resolve, reject) => {
    signal.throwIfAborted()
    let canvas: HTMLCanvasElement | undefined
    let viewport: { file: Blob; width: number; height: number } | undefined
    let queue = Promise.resolve()
    let settled = false

    function cleanup() {
      settled = true
      clearTimeout(timer)
      clearInterval(keepAlive)
      port.onMessage.removeListener(onMessage)
      port.onDisconnect.removeListener(disconnect)
      signal.removeEventListener('abort', cancel)
      if (canvas) canvas.width = canvas.height = 0
    }

    function fail(error: unknown) {
      if (settled) return
      cleanup()
      reject(error)
    }

    function cancel() {
      try { port.postMessage({ type: 'AXO_SCREENSHOT_CANCEL' }) } catch { /* Port already closed. */ }
      fail(new Error('Snímání bylo zrušeno.'))
    }

    function disconnect() {
      fail(new Error('Data Bridge se odpojil.'))
    }

    async function addFrame(png: string, region?: Region) {
      if (settled) return
      const file = await (await fetch(png)).blob()
      const bitmap = await createImageBitmap(file)
      try {
        if (settled) return
        if (!region) {
          viewport = { file, width: bitmap.width, height: bitmap.height }
          return
        }
        const scaleX = bitmap.width / region.viewportWidth
        const scaleY = bitmap.height / region.viewportHeight
        const pixelX = (value: number) => Math.round(value * scaleX)
        const pixelY = (value: number) => Math.round(value * scaleY)
        if (!canvas) {
          const width = pixelX(region.width)
          const height = pixelY(region.height)
          if (width > 16384 || height > 16384 || width * height > 32_000_000) {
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
          pixelX(region.sourceX), pixelY(region.sourceY), pixelX(region.clipWidth), pixelY(region.clipHeight),
          x, y, pixelX(region.x + region.clipWidth) - x, pixelY(region.y + region.clipHeight) - y,
        )
      } finally {
        bitmap.close()
      }
    }

    async function complete() {
      if (settled) return
      if (viewport) {
        cleanup()
        resolve(viewport)
        return
      }
      if (!canvas) throw new Error('Rozšíření nevrátilo žádný snímek.')
      const result = canvas
      const { width, height } = result
      const file = await new Promise<Blob | null>((done) => result.toBlob(done, 'image/png'))
      if (!file) throw new Error('Snímek se nepodařilo uložit.')
      if (settled) return
      cleanup()
      resolve({ file, width, height })
    }

    function onMessage(message: ScreenshotEvent) {
      if (message.id !== id || settled) return
      if (message.type === 'AXO_SCREENSHOT_STATUS') onStatus(message.message)
      if (message.type === 'AXO_SCREENSHOT_ERROR') fail(new Error(message.error))
      if (message.type === 'AXO_SCREENSHOT_FRAME') {
        queue = queue.then(() => addFrame(message.png, message.region)).catch((error) => {
          try { port.postMessage({ type: 'AXO_SCREENSHOT_CANCEL' }) } catch { /* Port already closed. */ }
          fail(error)
        })
      }
      if (message.type === 'AXO_SCREENSHOT_DONE') void queue.then(complete).catch(fail)
    }

    const timer = window.setTimeout(cancel, 125000)
    const keepAlive = window.setInterval(() => {
      // The AXO tab is in the background while the selection is on the page.
      try { port.postMessage({ type: 'AXO_SCREENSHOT_PING' }) } catch { disconnect() }
    }, 10000)
    port.onMessage.addListener(onMessage)
    port.onDisconnect.addListener(disconnect)
    signal.addEventListener('abort', cancel, { once: true })
    try {
      port.postMessage({ type: 'AXO_SCREENSHOT', id, mode, selector })
    } catch {
      disconnect()
    }
  })
}

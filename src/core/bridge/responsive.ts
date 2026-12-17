import type { BridgeMessage } from '../../../extension/protocol.js'
import { screenshotImage } from './screenshot'
import { post } from './bridge'

/**
 * #74 Responsive Service, app side: real renders of the selected tab at the requested CSS widths
 * (extension/responsive.js). Each render reports the measured viewport, so a width the system did not allow is
 * shown as it was, never as the requested one. Desktop Chrome at that width, not device emulation.
 */
export const defaultWidths = [1440, 768, 390] as const

export type ResponsiveRender = {
  requested: number
  viewportWidth: number
  viewportHeight: number
  /** Horizontal overflow: `content` wider than `width` (both CSS px, root element). */
  layout: { width: number; content: number }
  capturedAt: number
  pageHeight: number
  /** Full document, composed from the measured regions at one width. */
  file: Blob
  /** #86: the tab zoom that brought the viewport to the requested width when the window could not (1 = none). */
  zoom?: number
}
/** #86: a width that failed on its own; the other widths were still captured. */
export type ResponsiveFailure = { requested: number; message: string }

type Event = Extract<BridgeMessage, { type: `AXO_RESPONSIVE_${string}` }>
let nextId = 0

/** Resolves with the renders in the requested order; a cancel, disconnect or failure rejects with the reason. */
export function renderWidths(port: chrome.runtime.Port, widths: readonly number[], signal: AbortSignal,
  onStatus: (message: string) => void, onRender?: (render: ResponsiveRender) => void,
  onFailure?: (failure: ResponsiveFailure) => void) {
  const id = ++nextId
  return new Promise<ResponsiveRender[]>((resolve, reject) => {
    signal.throwIfAborted()
    const renders: ResponsiveRender[] = []
    let skipped = 0
    const next = () => widths[renders.length + skipped]
    let queue = Promise.resolve()
    let settled = false
    const incomplete = new Error('Úplný snímek stránky se nepodařilo sestavit.')
    let image = screenshotImage({ fit: true })
    let x = 0, y = 0, rowHeight = 0, width = 0, height = 0
    let timer = window.setTimeout(() => stop(incomplete), 315000)
    function cleanup() {
      settled = true
      clearTimeout(timer)
      image.dispose()
      port.onMessage.removeListener(onMessage)
      port.onDisconnect.removeListener(disconnect)
      signal.removeEventListener('abort', cancel)
    }
    function fail(error: unknown) {
      if (settled) return
      cleanup()
      reject(error)
    }
    function cancel() {
      if (settled) return
      onStatus('Zastavuji snímání a vracím kartu…')
      clearTimeout(timer)
      timer = window.setTimeout(() => fail(new Error('Obnovení karty se nepodařilo ověřit. Zkontrolujte ji.')), 10000)
      try { post(port, { type: 'AXO_RESPONSIVE_CANCEL' }) } catch { disconnect() }
    }
    function stop(error: unknown) {
      if (settled) return
      try { post(port, { type: 'AXO_RESPONSIVE_CANCEL' }) } catch { /* Port already closed. */ }
      fail(error)
    }
    function disconnect() {
      fail(new Error('Data Bridge se odpojil.'))
    }
    function onMessage(message: Event) {
      if (!message?.type?.startsWith('AXO_RESPONSIVE_') || message.id !== id || settled) return
      if (message.type === 'AXO_RESPONSIVE_STATUS' && !signal.aborted) onStatus(message.message)
      // #94 I11 review: after a stop only a confirmed return is a plain cancel; a failed return stays a warning.
      else if (message.type === 'AXO_RESPONSIVE_ERROR') fail(signal.aborted && message.error.endsWith('Náhledy byly zrušeny.')
        ? new DOMException('Náhledy byly zrušeny.', 'AbortError') : new Error(message.error))
      else if (message.type === 'AXO_RESPONSIVE_TILE') {
        queue = queue.then(async () => {
          if (settled || signal.aborted) return
          const r = message.region
          if (!y && !x) { width = r.width; height = r.height }
          if (!x) rowHeight = r.clipHeight
          if (message.requested !== next() || r.width !== width || r.height !== height ||
              r.x !== x || r.y !== y || r.clipHeight !== rowHeight || rowHeight < 1 || r.clipWidth < 1 ||
              x + r.clipWidth > width || y + rowHeight > height) throw incomplete
          await image.addFrame(message.png, r)
          x += r.clipWidth
          if (x === width) { x = 0; y += rowHeight }
        }).catch(stop)
      } else if (message.type === 'AXO_RESPONSIVE_FRAME') {
        queue = queue.then(async () => {
          if (settled || signal.aborted) return
          const { type: _type, id: _id, ...rest } = message
          if (message.requested !== next() || width !== rest.layout.content ||
              height !== rest.pageHeight || x || y !== height) throw incomplete
          const result = await image.complete()
          if (settled || !result) return
          image.dispose()
          image = screenshotImage({ fit: true })
          x = y = width = height = 0
          const render = { ...rest, file: result.file }
          renders.push(render)
          onRender?.(render)
        }).catch(stop)
      } else if (message.type === 'AXO_RESPONSIVE_RESTART') {
        // #94 I11: the layout of this width changed during capture; its parts are discarded and it starts again.
        queue = queue.then(() => {
          if (settled || signal.aborted) return
          if (message.requested !== next()) throw incomplete
          image.dispose()
          image = screenshotImage({ fit: true })
          x = y = width = height = 0
        }).catch(stop)
      } else if (message.type === 'AXO_RESPONSIVE_SKIP') {
        queue = queue.then(() => {
          if (settled || signal.aborted) return
          if (message.requested !== next()) throw incomplete
          // Tiles of the failed width are discarded; the next width starts a new image.
          image.dispose()
          image = screenshotImage({ fit: true })
          x = y = width = height = 0
          skipped++
          onFailure?.({ requested: message.requested, message: message.error })
        }).catch(stop)
      } else if (message.type === 'AXO_RESPONSIVE_DONE') {
        void queue.then(() => {
          if (settled) return
          if (signal.aborted) return fail(new Error('Náhledy byly zrušeny.'))
          if (renders.length + skipped !== widths.length || width) return fail(incomplete)
          cleanup()
          resolve(renders)
        })
      }
    }
    port.onMessage.addListener(onMessage)
    port.onDisconnect.addListener(disconnect)
    signal.addEventListener('abort', cancel, { once: true })
    try { post(port, { type: 'AXO_RESPONSIVE', id, widths: [...widths] }) } catch { disconnect() }
  })
}

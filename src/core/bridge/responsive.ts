import type { BridgeMessage } from '../../../extension/protocol.js'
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
  /** PNG of the visible area at that width. */
  file: Blob
}

type Event = Extract<BridgeMessage, { type: `AXO_RESPONSIVE_${string}` }>
let nextId = 0

/** Resolves with the renders in the requested order; a cancel, disconnect or failure rejects with the reason. */
export function renderWidths(port: chrome.runtime.Port, widths: readonly number[], signal: AbortSignal,
  onStatus: (message: string) => void, onRender?: (render: ResponsiveRender) => void) {
  const id = ++nextId
  return new Promise<ResponsiveRender[]>((resolve, reject) => {
    signal.throwIfAborted()
    const renders: ResponsiveRender[] = []
    let queue = Promise.resolve()
    let settled = false
    function cleanup() {
      settled = true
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
      try { post(port, { type: 'AXO_RESPONSIVE_CANCEL' }) } catch { /* Port already closed. */ }
      fail(new Error('Náhledy byly zrušeny.'))
    }
    function disconnect() {
      fail(new Error('Data Bridge se odpojil.'))
    }
    function onMessage(message: Event) {
      if (!message?.type?.startsWith('AXO_RESPONSIVE_') || message.id !== id || settled) return
      if (message.type === 'AXO_RESPONSIVE_STATUS') onStatus(message.message)
      else if (message.type === 'AXO_RESPONSIVE_ERROR') fail(new Error(message.error))
      else if (message.type === 'AXO_RESPONSIVE_FRAME') {
        const { png, type: _type, id: _id, ...rest } = message
        queue = queue.then(async () => {
          const render = { ...rest, file: await (await fetch(png)).blob() }
          if (settled) return
          renders.push(render)
          onRender?.(render)
        }).catch(fail)
      } else if (message.type === 'AXO_RESPONSIVE_DONE') {
        void queue.then(() => {
          if (settled) return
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

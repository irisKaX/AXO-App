import type { FetchedPage } from '../../../extension/protocol.js'
import { post, type BridgePort } from './bridge'

export type { FetchedPage }
export class FetchError extends Error {
  constructor(message: string, readonly kind: 'blocked' | 'error' | 'stopped' | 'access', readonly status?: number) {
    super(message)
  }
}

let nextFetch = 0

export function requestSitePage(port: BridgePort, url: string, signal: AbortSignal): Promise<FetchedPage> {
  const id = ++nextFetch
  return new Promise((resolve, reject) => {
    signal.throwIfAborted()
    function cleanup() {
      port.onMessage.removeListener(onMessage)
      port.onDisconnect.removeListener(disconnected)
      signal.removeEventListener('abort', stopped)
    }
    function disconnected() {
      cleanup()
      reject(new FetchError('Data Bridge se odpojil.', 'stopped'))
    }
    function stopped() {
      cleanup()
      reject(new FetchError('Sběr byl zastaven.', 'stopped'))
    }
    function onMessage(message: { type: string; id: number; page?: FetchedPage; error?: string; kind?: FetchError['kind']; status?: number }) {
      if (message.type !== 'AXO_SITE_RESULT' || message.id !== id) return
      cleanup()
      if (message.page) resolve(message.page)
      else reject(new FetchError(message.error ?? 'Stránku se nepodařilo načíst.', message.kind ?? 'error', message.status))
    }
    port.onMessage.addListener(onMessage)
    port.onDisconnect.addListener(disconnected)
    signal.addEventListener('abort', stopped, { once: true })
    try {
      post(port, { type: 'AXO_SITE_FETCH', id, url })
    } catch {
      disconnected()
    }
  })
}

export function cancelSiteFetch(port?: BridgePort) {
  try {
    if (port) post(port, { type: 'AXO_SITE_CANCEL' })
  } catch {
    // The bridge already disconnected.
  }
}

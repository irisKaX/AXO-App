type ImageResponse = { format: string; bytes: number; base64?: string }
let nextRequest = 0

export function requestWebImage(port: chrome.runtime.Port, capture: string, index: number,
  mode: 'metadata' | 'file', signal: AbortSignal): Promise<ImageResponse> {
  const id = ++nextRequest
  return new Promise((resolve, reject) => {
    signal.throwIfAborted()

    function cleanup() {
      window.clearTimeout(timer)
      port.onMessage.removeListener(onMessage)
      port.onDisconnect.removeListener(cancel)
      signal.removeEventListener('abort', cancel)
    }

    function cancel() {
      cleanup()
      reject(new Error('Obrázek není dostupný.'))
    }

    function onMessage(message: { type: string; id: number; image?: ImageResponse }) {
      if (message.type !== 'AXO_IMAGE_RESULT' || message.id !== id) return
      cleanup()
      if (message.image) resolve(message.image)
      else reject(new Error('Obrázek se nepodařilo načíst.'))
    }

    const timer = window.setTimeout(cancel, 14000)
    port.onMessage.addListener(onMessage)
    port.onDisconnect.addListener(cancel)
    signal.addEventListener('abort', cancel, { once: true })
    try {
      port.postMessage({ type: 'AXO_IMAGE', id, capture, index, mode })
    } catch {
      cancel()
    }
  })
}

import type { ImageResponse } from '../../../extension/protocol.js'
import { post } from './bridge'

let nextRequest = 0

// Data Bridge serves at most 8 image requests of one capture at a time and refuses the rest,
// so requests wait here for a free slot instead of failing when many rows come into view.
const maxActive = 6
let active = 0
const waiting: (() => void)[] = []

function acquire(signal: AbortSignal) {
  if (active < maxActive) {
    active++
    return Promise.resolve()
  }
  return new Promise<void>((resolve, reject) => {
    function start() {
      signal.removeEventListener('abort', abort)
      active++
      resolve()
    }
    function abort() {
      const index = waiting.indexOf(start)
      if (index >= 0) waiting.splice(index, 1)
      reject(new Error('Obrázek není dostupný.'))
    }
    waiting.push(start)
    signal.addEventListener('abort', abort, { once: true })
  })
}

function release() {
  active--
  waiting.shift()?.()
}

function send(port: chrome.runtime.Port, capture: string, index: number,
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

    function onMessage(message: { type: string; id: number; image?: ImageResponse; access?: string }) {
      if (message.type !== 'AXO_IMAGE_RESULT' || message.id !== id) return
      cleanup()
      if (message.image) resolve(message.image)
      // #86: the origin AXO lacks access to, when that was the reason (siteAccess origin, never a full URL).
      else reject(Object.assign(new Error('Obrázek se nepodařilo načíst.'), message.access ? { access: message.access } : {}))
    }

    const timer = window.setTimeout(cancel, 14000)
    port.onMessage.addListener(onMessage)
    port.onDisconnect.addListener(cancel)
    signal.addEventListener('abort', cancel, { once: true })
    try {
      post(port, { type: 'AXO_IMAGE', id, capture, index, mode })
    } catch {
      cancel()
    }
  })
}

export async function requestWebImage(port: chrome.runtime.Port, capture: string, index: number,
  mode: 'metadata' | 'file', signal: AbortSignal): Promise<ImageResponse> {
  signal.throwIfAborted()
  await acquire(signal)
  try {
    return await send(port, capture, index, mode, signal)
  } finally {
    release()
  }
}

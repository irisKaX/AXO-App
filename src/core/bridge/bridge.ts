import { PORT_NAME, PROTOCOL, type AppMessage, type Hello } from '../../../extension/protocol.js'
import { capabilitiesOf, type Capability } from './capabilities'

const extensionId = 'hlcfcfhdndlpgikicmaanmjalmmekedd'

export type BridgePort = chrome.runtime.Port

export type {
  BridgeMessage as BridgeEvent, BrowserTab, Capture, OfferCard, PageMetadata, PageSelection,
} from '../../../extension/protocol.js'

export type BridgeStatus =
  | { label: 'Not connected' }
  | { label: 'Connected' | 'Update required'; version: string; capabilities: Capability[] }

/** AXO packaged inside the extension talks to its own service worker; the hosted preview addresses it by ID. */
export const nativeApp = typeof location !== 'undefined' && location.protocol === 'chrome-extension:'

function send<T>(message: { type: 'AXO_HELLO' }): Promise<T | undefined> {
  const runtime = globalThis.chrome?.runtime
  if (!runtime?.sendMessage) return Promise.resolve(undefined)
  return new Promise((resolve) => {
    const timeout = window.setTimeout(() => resolve(undefined), 3000)
    try {
      const done = (response: T) => {
        window.clearTimeout(timeout)
        resolve(runtime.lastError ? undefined : response)
      }
      if (nativeApp) runtime.sendMessage(message, done)
      else runtime.sendMessage(extensionId, message, done)
    } catch {
      window.clearTimeout(timeout)
      resolve(undefined)
    }
  })
}

export async function connectToBridge(): Promise<BridgeStatus> {
  const hello = await send<Hello>({ type: 'AXO_HELLO' })
  if (!hello || typeof hello.version !== 'string' || !/^\d+(\.\d+){1,3}$/.test(hello.version)) {
    return { label: 'Not connected' }
  }
  return {
    label: hello.protocol === PROTOCOL ? 'Connected' : 'Update required',
    version: hello.version,
    capabilities: capabilitiesOf(hello.version, hello.capabilities),
  }
}

export function openBridge(): BridgePort | undefined {
  try {
    const runtime = globalThis.chrome?.runtime
    return nativeApp ? runtime?.connect({ name: PORT_NAME }) : runtime?.connect(extensionId, { name: PORT_NAME })
  } catch {
    return undefined
  }
}

/** Sends a protocol message; the type checks its shape against extension/protocol.js. */
export function post(port: BridgePort, message: AppMessage) {
  port.postMessage(message)
}

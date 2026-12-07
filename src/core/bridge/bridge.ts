const extensionId = 'hlcfcfhdndlpgikicmaanmjalmmekedd'
const protocol = 2

export type BridgePort = chrome.runtime.Port

export type BridgeStatus =
  | { label: 'Not connected' }
  | { label: 'Connected' | 'Update required'; version: string }

type Pair = { name: string; content: string }

export type OfferCard = {
  id: string
  visible: boolean
  title: string
  subtitle: string
  prices: { current: string; old: string; label: string }[]
  priceNotes: string[]
  features: { value: string; label: string; source: 'page' | 'html' | 'unavailable' }[]
  lines: string[]
}

export type PageMetadata = {
  /** Page address without its query and fragment. */
  url: string
  /** Whether the page address had a query; absent in Data Bridge 0.5.0 and older. */
  hasQuery?: boolean
  title: string
  metaTitle: string
  description: string
  canonical: string
  robots: Pair[]
  headings: { level: number; text: string }[]
  links: string[]
  imageVisibility?: true
  images: {
    url: string
    alt: string | null
    visible?: boolean
    kind?: 'image' | 'background'
    width?: number
    height?: number
    renderedWidth?: number
    renderedHeight?: number
    loading?: 'lazy' | 'eager'
  }[]
  openGraph: Pair[]
  structured: string[]
  /** Visible product and tariff cards; absent in Data Bridge 0.4.7 and older. */
  offerCards?: OfferCard[]
  structuredMarkup: { type: string; property: string; value: string }[]
  truncated: boolean
}

export type Capture = { data: PageMetadata; capturedAt: number; imageCapture?: string } | { error: string }

function send<T>(message: object): Promise<T | undefined> {
  const runtime = globalThis.chrome?.runtime
  if (!runtime?.sendMessage) return Promise.resolve(undefined)
  return new Promise((resolve) => {
    const timeout = window.setTimeout(() => resolve(undefined), 3000)
    try {
      runtime.sendMessage(extensionId, message, (response: T) => {
        window.clearTimeout(timeout)
        resolve(runtime.lastError ? undefined : response)
      })
    } catch {
      window.clearTimeout(timeout)
      resolve(undefined)
    }
  })
}

export async function connectToBridge(): Promise<BridgeStatus> {
  const hello = await send<{ protocol: number; version: string }>({ type: 'AXO_HELLO' })
  if (!hello || typeof hello.version !== 'string' || !/^\d+(\.\d+){1,3}$/.test(hello.version)) {
    return { label: 'Not connected' }
  }
  return { label: hello.protocol === protocol ? 'Connected' : 'Update required', version: hello.version }
}

export type BrowserTab = { id: number; title: string; url: string }

export type PageSelection =
  | { kind: 'tab'; tabId: number }
  | { kind: 'url'; url: string }

export type BridgeEvent =
  | { type: 'AXO_TABS'; tabs: BrowserTab[] }
  | { type: 'AXO_TAB_CHANGED'; tabId: number }
  | { type: 'AXO_RESULT'; id: number; result: Capture }

export function openBridge(): BridgePort | undefined {
  try {
    return globalThis.chrome?.runtime?.connect(extensionId, { name: 'AXO_DATA_V2' })
  } catch {
    return undefined
  }
}

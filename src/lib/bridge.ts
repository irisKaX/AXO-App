const extensionId = 'hlcfcfhdndlpgikicmaanmjalmmekedd'
const protocol = 1

export type BridgeStatus =
  | { label: 'Not connected' }
  | { label: 'Connected' | 'Update required'; version: string }

type Pair = { name: string; content: string }

type PageMetadata = {
  url: string
  title: string
  metaTitle: string
  description: string
  canonical: string
  robots: Pair[]
  headings: { level: number; text: string }[]
  links: string[]
  images: { url: string; alt: string | null }[]
  openGraph: Pair[]
  structured: string[]
  structuredMarkup: { type: string; property: string; value: string }[]
  truncated: boolean
}

export type Capture = { data: PageMetadata; capturedAt: number } | { error: string }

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

export async function readCapture(): Promise<Capture | null> {
  const response = await send<{ protocol: number; capture: Capture | null }>({
    type: 'AXO_READ_CAPTURE', protocol,
  })
  if (response?.protocol !== protocol) return { error: 'The extension did not respond.' }
  return response.capture
}

export function comparableUrl(address: string) {
  const url = new URL(address)
  url.search = ''
  url.hash = ''
  return url.href
}

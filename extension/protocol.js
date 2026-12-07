// AXO Data Bridge protocol: the single definition of the messages between AXO and the extension.
// The service worker validates every message from the app with parseAppMessage; AXO imports the
// same types (TypeScript reads this JSDoc), so both sides change together. No Chrome APIs here.

export const PROTOCOL = 2
export const PORT_NAME = 'AXO_DATA_V2'
/** Hosted preview of AXO (GitHub Pages). */
export const HOSTED_APP = 'https://iriskax.github.io/AXO-App/'
/** AXO packaged inside the extension (the native target); path relative to the extension root. */
export const NATIVE_APP = 'app/index.html'

/**
 * What this Data Bridge can do. AXO checks capabilities instead of comparing version numbers.
 * Older bridges do not send them; AXO then derives them from the version (src/core/bridge/capabilities.ts).
 * @typedef {'metadata' | 'tabs' | 'images' | 'screenshots' | 'color-picker' | 'site-fetch' | 'page-query' | 'native-app'} Capability
 */
/** @type {readonly Capability[]} */
export const CAPABILITIES = Object.freeze(['metadata', 'tabs', 'images', 'screenshots', 'color-picker', 'site-fetch', 'page-query', 'native-app'])

/** @typedef {{ protocol: number, version: string, capabilities?: Capability[] }} Hello */

// --- Data ------------------------------------------------------------------------------------------------

/** @typedef {{ name: string, content: string }} Pair */
/**
 * @typedef {{
 *   id: string, visible: boolean, title: string, subtitle: string,
 *   prices: { current: string, old: string, label: string }[], priceNotes: string[],
 *   features: { value: string, label: string, source: 'page' | 'html' | 'unavailable' }[], lines: string[],
 * }} OfferCard
 */
/**
 * @typedef {{
 *   url: string, alt: string | null, visible?: boolean, kind?: 'image' | 'background',
 *   width?: number, height?: number, renderedWidth?: number, renderedHeight?: number, loading?: 'lazy' | 'eager',
 * }} PageImage
 */
/**
 * Page data read by collect.js.
 * @typedef {{
 *   url: string,
 *   hasQuery?: boolean,
 *   title: string, metaTitle: string, description: string, canonical: string,
 *   robots: Pair[], headings: { level: number, text: string }[], links: string[],
 *   imageVisibility?: true, images: PageImage[], openGraph: Pair[], structured: string[],
 *   offerCards?: OfferCard[], structuredMarkup: { type: string, property: string, value: string }[],
 *   truncated: boolean,
 * }} PageMetadata
 * `url` has no query or fragment; `hasQuery` (Data Bridge 0.5.1 and newer) says whether the page had a query.
 * `offerCards` is absent in Data Bridge 0.4.7 and older.
 */
/** @typedef {{ data: PageMetadata, capturedAt: number, imageCapture?: string } | { error: string }} Capture */
/** @typedef {{ id: number, title: string, url: string }} BrowserTab */
/** @typedef {{ kind: 'tab', tabId: number } | { kind: 'url', url: string }} PageSelection */
/** @typedef {'full' | 'viewport' | 'element' | 'area'} ScreenshotMode */
/**
 * @typedef {{ width: number, height: number, viewportWidth: number, viewportHeight: number,
 *   sourceX: number, sourceY: number, x: number, y: number, clipWidth: number, clipHeight: number }} ScreenshotRegion
 */
/** @typedef {{ id: string, hex: string, at: number, copied?: boolean }} ColorRecord */
/** @typedef {{ finalUrl: string, status: number, contentType: string, body: string }} FetchedPage */
/** @typedef {{ format: string, bytes: number, base64?: string }} ImageResponse */

// --- App → Data Bridge -----------------------------------------------------------------------------------

/**
 * @typedef {{ type: 'AXO_METADATA', id: number, source: PageSelection }
 *   | { type: 'AXO_CANCEL' } | { type: 'AXO_SYNC' }
 *   | { type: 'AXO_IMAGE', id: number, capture: string, index: number, mode: 'metadata' | 'file' }
 *   | { type: 'AXO_SITE_FETCH', id: number, url: string } | { type: 'AXO_SITE_CANCEL' }
 *   | { type: 'AXO_SCREENSHOT', id: number, mode: ScreenshotMode, selector: string }
 *   | { type: 'AXO_SCREENSHOT_CANCEL' } | { type: 'AXO_SCREENSHOT_PING' }
 *   | { type: 'AXO_COLOR_SYNC' } | { type: 'AXO_COLOR_ARM' } | { type: 'AXO_COLOR_CANCEL' }} AppMessage
 */

// --- Data Bridge → app -----------------------------------------------------------------------------------

/**
 * @typedef {{ type: 'AXO_TABS', tabs: BrowserTab[] } | { type: 'AXO_TAB_CHANGED', tabId: number }
 *   | { type: 'AXO_RESULT', id: number, result: Capture }
 *   | { type: 'AXO_IMAGE_RESULT', id: number, image?: ImageResponse, error?: string }
 *   | { type: 'AXO_SITE_RESULT', id: number, page?: FetchedPage, error?: string, kind?: 'blocked' | 'error' | 'stopped', status?: number }
 *   | { type: 'AXO_SCREENSHOT_STATUS', id: number, message: string }
 *   | { type: 'AXO_SCREENSHOT_FRAME', id: number, png: string, region?: ScreenshotRegion }
 *   | { type: 'AXO_SCREENSHOT_DONE', id: number } | { type: 'AXO_SCREENSHOT_ERROR', id: number, error: string }
 *   | { type: 'AXO_COLOR_HISTORY', colors: ColorRecord[] }
 *   | { type: 'AXO_COLOR_STATE', state: 'armed' | 'idle', message?: string }} BridgeMessage
 */

// --- Validation of app messages --------------------------------------------------------------------------

/** @param {unknown} value */
const positiveId = (value) => Number.isSafeInteger(value) && /** @type {number} */ (value) > 0

/** @param {unknown} value @returns {value is Record<string, unknown>} */
const record = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value)

const bare = new Set(['AXO_CANCEL', 'AXO_SYNC', 'AXO_SITE_CANCEL', 'AXO_SCREENSHOT_PING', 'AXO_COLOR_SYNC', 'AXO_COLOR_ARM', 'AXO_COLOR_CANCEL'])

/**
 * Accepts a message from AXO only in its exact shape; anything else is undefined and ignored.
 * Addresses are checked further by the service worker (pageUrl, fetch rules).
 * @param {unknown} message
 * @returns {AppMessage | undefined}
 */
export function parseAppMessage(message) {
  if (!record(message) || typeof message.type !== 'string') return undefined
  const size = Object.keys(message).length
  const { type } = message
  if (bare.has(type)) return size === 1 ? /** @type {AppMessage} */ ({ type }) : undefined
  // Older AXO versions sent extra fields with a screenshot cancel; it is accepted in any shape.
  if (type === 'AXO_SCREENSHOT_CANCEL') return { type }
  if (type === 'AXO_METADATA') {
    const { id, source } = message
    if (size !== 3 || !positiveId(id) || !record(source) || Object.keys(source).length !== 2) return undefined
    if (source.kind === 'tab' && Number.isSafeInteger(source.tabId) && /** @type {number} */ (source.tabId) >= 0) {
      return { type, id: /** @type {number} */ (id), source: { kind: 'tab', tabId: /** @type {number} */ (source.tabId) } }
    }
    if (source.kind === 'url' && typeof source.url === 'string') {
      return { type, id: /** @type {number} */ (id), source: { kind: 'url', url: source.url } }
    }
    return undefined
  }
  if (type === 'AXO_IMAGE') {
    const { id, capture, index, mode } = message
    if (size !== 5 || !positiveId(id)) return undefined
    // A request with an identifiable id is always answered; invalid fields can never match a capture.
    const valid = typeof capture === 'string' && Number.isSafeInteger(index) && /** @type {number} */ (index) >= 0 &&
      (mode === 'metadata' || mode === 'file')
    return valid
      ? { type, id: /** @type {number} */ (id), capture, index: /** @type {number} */ (index), mode }
      : { type, id: /** @type {number} */ (id), capture: '', index: -1, mode: 'metadata' }
  }
  if (type === 'AXO_SITE_FETCH') {
    const { id, url } = message
    if (size !== 3 || !positiveId(id) || typeof url !== 'string') return undefined
    return { type, id: /** @type {number} */ (id), url }
  }
  if (type === 'AXO_SCREENSHOT') {
    const { id, mode, selector } = message
    if (size !== 4 || !positiveId(id) || (mode !== 'viewport' && mode !== 'full' && mode !== 'element' && mode !== 'area') ||
        typeof selector !== 'string' || selector.length > 2000 || (selector && mode !== 'element')) return undefined
    return { type, id: /** @type {number} */ (id), mode, selector }
  }
  return undefined
}

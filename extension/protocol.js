// AXO Data Bridge protocol: the single definition of the messages between AXO and the extension.
// The service worker validates every message from the app with parseAppMessage; AXO imports the
// same types (TypeScript reads this JSDoc), so both sides change together. No Chrome APIs here.

/** Query and fragment can both select a different document view. Only this bit leaves the tab.
 * @param {{search: string, hash: string}} url */
export function hasUrlVariant(url) {
  return Boolean(url.search || url.hash)
}

export const PROTOCOL = 2
export const PORT_NAME = 'AXO_DATA_V2'
/** Hosted preview of AXO (GitHub Pages). */
export const HOSTED_APP = 'https://iriskax.github.io/AXO-App/'
/** Only these Pages entry points may connect to the bridge. @param {string | undefined} value */
export function isHostedApp(value) {
  if (!value) return false
  try {
    const url = new URL(value)
    const base = new URL(HOSTED_APP)
    return url.origin === base.origin &&
      ['', 'index.html', 'next/', 'next/index.html'].some(path => url.pathname === base.pathname + path)
  } catch { return false }
}

/** AXO packaged inside the extension (the native target); path relative to the extension root. */
export const NATIVE_APP = 'app/index.html'

/**
 * What this Data Bridge can do. AXO checks capabilities instead of comparing version numbers.
 * Older bridges do not send them; AXO then derives them from the version (src/core/bridge/capabilities.ts).
 * @typedef {'metadata' | 'tabs' | 'images' | 'screenshots' | 'color-picker' | 'site-fetch' | 'page-query' | 'native-app' | 'site-access' | 'responsive'} Capability
 */
/** @type {readonly Capability[]} */
export const CAPABILITIES = Object.freeze(['metadata', 'tabs', 'images', 'screenshots', 'color-picker', 'site-fetch', 'page-query', 'native-app', 'site-access', 'responsive'])

/** @typedef {{ protocol: number, version: string, capabilities?: Capability[] }} Hello */

// --- Data ------------------------------------------------------------------------------------------------

/** @typedef {{ name: string, content: string, exact?: boolean, invalid?: true }} Pair */
/** Only a live, public og:image rendition is exact. A masked address is not a request target. */
/**
 * @typedef {{
 *   id: string, visible: boolean, title: string, subtitle: string, partial?: boolean, coverage?: import('../src/core/collector/coverage').OfferCoverage, sku?: string, productID?: string,
 *   prices: { current: string, old: string, label: string, visible?: boolean }[], priceNotes: string[],
 *   features: { value: string, label: string, source: 'page' | 'html' | 'unavailable' }[], lines: string[],
 * }} OfferCard
 */
/**
 * @typedef {{
 *   url: string, alt: string | null, visible?: boolean, kind?: 'image' | 'background',
 *   width?: number, height?: number, renderedWidth?: number, renderedHeight?: number, loading?: 'lazy' | 'eager',
 *   global?: boolean, failed?: boolean, responsive?: boolean, component?: string, componentUnverified?: true,
 * }} PageImage
 * `component` (#94 I12, 0.6.33): CMS ID of the nearest enclosing component with a real ID (domain rules), only among the
 * reported components; absent when there is none. `componentUnverified`: the element lies at or after the point where
 * the component read was cut (limits), so a nearer component may be unread; no link is claimed. Never inferred from position.
 * `failed` (#74): loading finished without an image. `responsive` (#74): the element offers srcset or picture sources.
 */
/**
 * #74 CTA evidence: a button or button-like element, read only, never clicked. `action` is what the markup documents;
 * `unknown` means unverified, not broken. `nameSource` `withheld`: inside a form or editable area, the text is not read.
 * @typedef {{ kind: 'button' | 'submit' | 'role-button', name: string, nameSource: 'text' | 'label' | 'title' | 'value' | 'none' | 'withheld',
 *   action: 'submit' | 'popup' | 'toggle' | 'unknown', form?: 'same-origin' | 'other-origin', cmsId?: string, disabled?: boolean,
 *   visible: boolean, global?: boolean }} PageControl
 */
/** @typedef {{ url: string, anchor: string, cmsId?: string, missingName?: boolean, missingFragment?: boolean, emptyTarget?: boolean, action?: 'popup'|'toggle', rel: string, target: string, global?: boolean, cta?: boolean, location?: 'main'|'header'|'mega'|'footer'|'unknown', exact?: boolean, display?: string, position?: number }} LinkDetail */
/**
 * Page data read by collect.js.
 * @typedef {{
 *   url: string,
 *   protection?: number, hasQuery?: boolean, pageVariant?: string,
 *   title: string, metaTitle: string, description: string, canonical: string,
 *   robots: Pair[], headings: { level: number, text: string, textUnavailable?: boolean, global?: boolean, hidden?: boolean, srOnly?: boolean }[], links: string[],
 *   linkDetails?: LinkDetail[], otherLinks?: LinkDetail[],
 *   diagnostics?: import('../src/core/collector/diagnostics').Diagnostics,
 *   imageVisibility?: true, images: PageImage[], openGraph: Pair[], structured: string[],
 *   components?: import('../src/core/domains/adapter').ComponentIdentity[],
 *   metaEvidence?: string[], offerCards?: OfferCard[], imageComponents?: true, controls?: PageControl[], structuredMarkup: { type: string, property: string, value: string }[],
 *   truncated: boolean,
 *   headingLocator?: string, linkLocator?: string, xray?: { token: string, item: string },
 * }} PageMetadata
 * `url` has no query or fragment; `hasQuery` (Data Bridge 0.5.1 and newer) is the historical wire name for a variant (query, or fragment since #28).
 * `pageVariant` (P0.3): the query when it is exactly a declared numeric pagination `?page=N`; absent for any other variant.
 * `offerCards` is absent in Data Bridge 0.4.7 and older. `imageComponents` (#94 I12): this read linked images to components.
 * `headingLocator` (0.6.5, #56) names the live heading elements this read collected, kept only in the read document; never stored.
 * `linkLocator` (0.6.5, #53) does the same for the elements of `linkDetails`. `display` (0.6.5, #36) is the safe presented
 * target of a link (linkContext.ts `presentTarget`), never a request address; older evidence has only `url`.
 * #74 (0.6.7): `controls`, `linkDetails[].cta`, `headings[].hidden`/`srOnly` (concealment in controls.ts); absent in older evidence.
 * #86 (0.6.8): `linkDetails[].action`/`otherLinks[].action` (`popup` | `toggle`) for an anchor without destination that declares a scripted action in ARIA; such an anchor has no `emptyTarget`.
 * `global` (Data Bridge 0.6.1 and newer, src/core/collector/relevance.ts) marks a row outside the page's own content.
 */
/**
 * `access` (Data Bridge with `site-access`) names the origin, e.g. `https://example.com`, that the bridge
 * may not read; AXO then offers to request access to it.
 * `pdfs` (#101, 0.6.16): each PDF with the name and size its page states next to the link, if any; never stored.
 * @typedef {{ data: PageMetadata, capturedAt: number, pdfs?: { url: string, title?: string, size?: string }[], imageCapture?: string } | { error: string, access?: string }} Capture
 */
/** @typedef {{ id: number, windowId?: number, title: string, url: string, hasQuery?: boolean, pageVariant?: string }} BrowserTab */
/** @typedef {{ kind: 'tab', tabId: number } | { kind: 'url', url: string }} PageSelection */
/** @typedef {'full' | 'viewport' | 'element' | 'area'} ScreenshotMode */
/**
 * @typedef {{ width: number, height: number, viewportWidth: number, viewportHeight: number,
 *   sourceX: number, sourceY: number, x: number, y: number, clipWidth: number, clipHeight: number }} ScreenshotRegion
 */
/** @typedef {{ id: string, hex: string, at: number, copied?: boolean }} ColorRecord */
/** `robotsHeader` (#74): the X-Robots-Tag response header, '' when absent; missing from older bridges.
 * @typedef {{ finalUrl: string, status: number, contentType: string, body: string, robotsHeader?: string }} FetchedPage */
/** @typedef {{ format: string, bytes: number, base64?: string }} ImageResponse */
/**
 * Web access granted to Data Bridge. `pattern` is a Chrome match pattern such as `https://example.com/*`;
 * `persistent` is false for access granted only until the browser restarts.
 * @typedef {{ pattern: string, persistent: boolean }} AccessGrant
 */

// --- App → Data Bridge -----------------------------------------------------------------------------------

/**
 * @typedef {{ type: 'AXO_METADATA', id: number, source: PageSelection }
 *   | { type: 'AXO_SELECT_SOURCE', source: PageSelection }
 *   | { type: 'AXO_CANCEL' } | { type: 'AXO_SYNC' }
 *   | { type: 'AXO_IMAGE', id: number, capture: string, index: number, mode: 'metadata' | 'file' }
 *   | { type: 'AXO_SITE_FETCH', id: number, url: string } | { type: 'AXO_SITE_CANCEL' }
 *   | { type: 'AXO_SCREENSHOT', id: number, mode: ScreenshotMode, selector: string, hideFixed?: boolean, countdown?: boolean }
 *   | { type: 'AXO_SCREENSHOT_CANCEL' } | { type: 'AXO_SCREENSHOT_PING' }
 *   | { type: 'AXO_RESPONSIVE', id: number, widths: number[] } | { type: 'AXO_RESPONSIVE_CANCEL' }
 *   | { type: 'AXO_COLOR_SYNC' } | { type: 'AXO_COLOR_ARM' } | { type: 'AXO_COLOR_CANCEL' }
 *   | { type: 'AXO_ACCESS_REQUEST', id: number, origins: string[] } | { type: 'AXO_ACCESS_REVOKE', pattern: string }} AppMessage
 */

// --- Data Bridge → app -----------------------------------------------------------------------------------

/**
 * @typedef {{ type: 'AXO_TABS', tabs: BrowserTab[] } | { type: 'AXO_TAB_CHANGED', tabId: number, reload?: boolean }
 *   | { type: 'AXO_RESULT', id: number, result: Capture }
 *   | { type: 'AXO_IMAGE_RESULT', id: number, image?: ImageResponse, error?: string, access?: string }
 *   | { type: 'AXO_SITE_RESULT', id: number, page?: FetchedPage, error?: string, kind?: 'blocked' | 'error' | 'stopped' | 'access', status?: number, access?: string }
 *   | { type: 'AXO_SCREENSHOT_STATUS', id: number, message: string }
 *   | { type: 'AXO_SCREENSHOT_FRAME', id: number, png: string, region?: ScreenshotRegion }
 *   | { type: 'AXO_SCREENSHOT_DONE', id: number } | { type: 'AXO_SCREENSHOT_ERROR', id: number, error: string }
 *   | { type: 'AXO_RESPONSIVE_STATUS', id: number, message: string }
 *   | { type: 'AXO_RESPONSIVE_TILE', id: number, requested: number, png: string, region: ScreenshotRegion }
 *   | { type: 'AXO_RESPONSIVE_FRAME', id: number, requested: number, viewportWidth: number, viewportHeight: number,
 *       layout: { width: number, content: number }, capturedAt: number, pageHeight: number, zoom?: number }
 *   | { type: 'AXO_RESPONSIVE_SKIP', id: number, requested: number, error: string }
 *   | { type: 'AXO_RESPONSIVE_RESTART', id: number, requested: number, reason: string }
 *   | { type: 'AXO_RESPONSIVE_DONE', id: number } | { type: 'AXO_RESPONSIVE_ERROR', id: number, error: string }
 *   | { type: 'AXO_COLOR_HISTORY', colors: ColorRecord[] }
 *   | { type: 'AXO_COLOR_STATE', state: 'armed' | 'idle', message?: string }
 *   | { type: 'AXO_ACCESS', grants: AccessGrant[] } | { type: 'AXO_ACCESS_RESULT', id: number, granted: boolean }} BridgeMessage
 */

// --- Web access --------------------------------------------------------------------------------------------

/** Most origins in one access request; AXO asks for more in further requests. */
export const ACCESS_BATCH = 20

// One concrete host: DNS labels, IPv4 or bracketed IPv6. Wildcards (`*`) never reach a request.
const singleHost = /^(?:[a-z0-9_](?:[a-z0-9_-]*[a-z0-9_])?(?:\.[a-z0-9_](?:[a-z0-9_-]*[a-z0-9_])?)*\.?|\[[0-9a-f:.]+\])$/i

/**
 * The origin of a web address (`https://example.com`), or undefined for anything that is not http(s)
 * on one concrete host.
 * @param {unknown} value
 */
export function webOrigin(value) {
  if (typeof value !== 'string' || value.length > 8192) return undefined
  try {
    const url = new URL(value)
    if ((url.protocol !== 'https:' && url.protocol !== 'http:') || url.username || url.password || !singleHost.test(url.hostname)) return undefined
    return url.origin
  } catch {
    return undefined
  }
}

/** The match pattern Data Bridge requests for an origin: every path and port of its host. @param {string} origin */
export function originPattern(origin) {
  const url = new URL(origin)
  if (!singleHost.test(url.hostname)) throw new Error('Access is requested for single hosts only.')
  return `${url.protocol}//${url.hostname}/*`
}

/**
 * Whether a granted match pattern covers an address. Handles the patterns Chrome reports for web access:
 * scheme `*`, `http` or `https`; host `*`, `*.example.com` or exact; any path (AXO only grants `/*`).
 * @param {string} pattern @param {string} address
 */
export function patternCovers(pattern, address) {
  const match = /^(\*|https?):\/\/(\*|(?:\*\.)?[^/*]+)(\/.*)$/.exec(pattern)
  let url
  try { url = new URL(address) } catch { return false }
  if (!match || (url.protocol !== 'https:' && url.protocol !== 'http:')) return false
  const [, scheme, host, path] = match
  if (scheme !== '*' && scheme + ':' !== url.protocol) return false
  const hostname = url.hostname
  if (host !== '*' && host !== hostname && !(host.startsWith('*.') &&
      (hostname === host.slice(2) || hostname.endsWith(host.slice(1))))) return false
  const glob = new RegExp('^' + path.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$')
  return glob.test(url.pathname + url.search)
}

// --- Validation of app messages --------------------------------------------------------------------------

/** @param {unknown} value */
const positiveId = (value) => Number.isSafeInteger(value) && /** @type {number} */ (value) > 0

/** @param {unknown} value @returns {value is Record<string, unknown>} */
const record = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value)

const bare = new Set(['AXO_RESPONSIVE_CANCEL', 'AXO_CANCEL', 'AXO_SYNC', 'AXO_SITE_CANCEL', 'AXO_SCREENSHOT_PING', 'AXO_COLOR_SYNC', 'AXO_COLOR_ARM', 'AXO_COLOR_CANCEL'])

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
  if (type === 'AXO_METADATA' || type === 'AXO_SELECT_SOURCE') {
    const { id, source } = message
    if (type === 'AXO_METADATA' ? size !== 3 || !positiveId(id) : size !== 2) return undefined
    if (!record(source) || Object.keys(source).length !== 2) return undefined
    /** @type {PageSelection} */
    let target
    if (source.kind === 'tab' && Number.isSafeInteger(source.tabId) && /** @type {number} */ (source.tabId) >= 0) {
      target = { kind: 'tab', tabId: /** @type {number} */ (source.tabId) }
    } else if (source.kind === 'url' && typeof source.url === 'string') {
      target = { kind: 'url', url: source.url }
    } else return undefined
    return type === 'AXO_SELECT_SOURCE' ? { type, source: target } : { type, id: /** @type {number} */ (id), source: target }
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
  if (type === 'AXO_ACCESS_REQUEST') {
    const { id, origins } = message
    if (size !== 3 || !positiveId(id)) return undefined
    // Only bare origins of single hosts, at most ACCESS_BATCH: the user is asked for exactly these hosts.
    // Any other request with a usable id is answered as not granted (no origins).
    const valid = Array.isArray(origins) && origins.length >= 1 && origins.length <= ACCESS_BATCH &&
      origins.every((origin) => typeof origin === 'string' && webOrigin(origin) === origin)
    return { type, id: /** @type {number} */ (id), origins: valid ? Array.from(new Set(/** @type {string[]} */ (origins))) : [] }
  }
  if (type === 'AXO_ACCESS_REVOKE') {
    const { pattern } = message
    if (size !== 2 || typeof pattern !== 'string' || pattern.length > 300 || !/^(\*|https?):\/\//.test(pattern)) return undefined
    return { type, pattern }
  }
  if (type === 'AXO_RESPONSIVE') {
    // #74: one to three distinct CSS pixel widths (responsive.js renders each in the selected tab).
    const { id, widths } = message
    if (size !== 3 || !positiveId(id) || !Array.isArray(widths) || widths.length < 1 || widths.length > 3 ||
        new Set(widths).size !== widths.length ||
        !widths.every((width) => Number.isSafeInteger(width) && width >= 320 && width <= 1920)) return undefined
    return { type, id: /** @type {number} */ (id), widths: /** @type {number[]} */ (widths) }
  }
  if (type === 'AXO_SCREENSHOT') {
    const { id, mode, selector, hideFixed, countdown } = message
    if (size !== 4 + Number('hideFixed' in message) + Number('countdown' in message) ||
        ('hideFixed' in message && typeof hideFixed !== 'boolean') ||
        ('countdown' in message && typeof countdown !== 'boolean') || !positiveId(id) || (mode !== 'viewport' && mode !== 'full' && mode !== 'element' && mode !== 'area') ||
        typeof selector !== 'string' || selector.length > 2000 || (selector && mode !== 'element')) return undefined
    return { type, id: /** @type {number} */ (id), mode, selector, hideFixed: hideFixed === true, countdown: countdown === true }
  }
  return undefined
}

import { adapterFor } from '../domains'
import type { StoredPage } from './database'

/** Identity of an asset within its domain, and where it comes from. */
export type IdentityResult = {
  key: string
  /** `real`: the site's own ID read by its domain adapter; `derived`: an address normalized by AXO. */
  kind: 'real' | 'derived'
  /** e.g. `o2:url-path` or `url`. */
  source: string
  variant?: string
}

/** Returns the identity of an asset address, or undefined to leave the address out. */
export type AssetIdentity = (url: URL, domain: string) => IdentityResult | undefined

// Query parameters kept in a stored address: only common image-variant parameters with a short plain
// value. Every other parameter is dropped, because an unknown one may be a token or a signature
// (CDN tokens such as hdnts or __token__, imgix `s`, AWS, Google Cloud, Azure SAS…).
const variantParameters = new Set(['w', 'width', 'h', 'height', 'q', 'quality', 'fm', 'format', 'fit', 'crop', 'dpr',
  'size', 'variant', 'v', 'version', 'rendition'])
const plainValue = /^[\w.,:-]{0,32}$/

/** The address of an asset as it may be stored: no user info, fragment or parameter outside the allowlist. */
export function storableAddress(value: URL): URL {
  const url = new URL(value)
  url.username = ''
  url.password = ''
  url.hash = ''
  const kept = Array.from(url.searchParams).filter(([name, parameter]) =>
    variantParameters.has(name.toLowerCase()) && plainValue.test(parameter))
  url.search = new URLSearchParams(kept).toString()
  return url
}

/** The adapter of the asset's own host decides first; otherwise the identity is the storable address. */
export const identifyAsset: AssetIdentity = (url) => {
  const adapter = adapterFor(url.hostname)
  const own = adapter?.assetIdentity(url)
  if (adapter && own) {
    return { key: own.key, kind: 'real', source: `${adapter.id}:${own.source}`, ...(own.variant ? { variant: own.variant } : {}) }
  }
  return { key: storableAddress(url).href, kind: 'derived', source: 'url' }
}

export function assetId(domain: string, key: string) {
  return JSON.stringify([domain, key])
}

/** A page address: http(s) without query, fragment or user info. */
export function pageAddress(value: string) {
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined
    url.username = ''
    url.password = ''
    url.search = ''
    url.hash = ''
    return url
  } catch {
    return undefined
  }
}

/** Parameter names that may hold a secret (the same rule as extension/collect.js for JSON-LD). */
export const secretParameter = /password|credential|secret|token|cookie|authorization|apikey|sessionid/i

/**
 * A canonical address as it may be stored: no user info or fragment, no secret-looking parameter, and no query
 * that only repeats the query of a stored final address. Only rows written before #14 keep such a final address:
 * their canonical was resolved against the redirect, so the origin of an equal query is unknown and it is
 * dropped. New writes store a clean final address, so the page's own SEO parameters (e.g. `?page=2`) stay.
 */
export function storableCanonical(value: string, finalUrl?: string) {
  let url: URL
  try { url = new URL(value) } catch { return undefined }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined
  url.username = ''
  url.password = ''
  url.hash = ''
  let redirectQuery = ''
  try { redirectQuery = finalUrl ? new URL(finalUrl).search : '' } catch { /* no final address */ }
  if (url.search && url.search === redirectQuery) url.search = ''
  const secrets = Array.from(url.searchParams.keys()).filter(name =>
    secretParameter.test(name.replace(/[-_.]/g, '')) ||
    /(?:^|[-_.])(?:sig|signature|auth|jwt|sid|session|code|privatekey|accesskey)(?:$|[-_.])/i.test(name))
  for (const name of secrets) url.searchParams.delete(name)
  return url.href
}

/**
 * A page of the Hledání index as it may be stored or transferred: its final address after a redirect and its
 * canonical address keep no token (Data Bridge keeps the query of an allowed redirect). Applied on every write,
 * on the one-time copy of AXO 0.1, in the transfer preview, export and import. The page key stays.
 */
export function storablePage(page: StoredPage): StoredPage {
  let next = page
  const canonical = page.meta?.find(({ name }) => name === 'canonical')
  if (canonical) {
    const value = storableCanonical(canonical.value, page.finalUrl)
    if (value !== canonical.value) next = { ...next, meta: page.meta!.flatMap((entry) => entry.name !== 'canonical' ? [entry] : value ? [{ ...entry, value }] : []) }
  }
  if (page.finalUrl === undefined) return next
  const finalUrl = pageAddress(page.finalUrl)?.href
  if (finalUrl) return finalUrl === page.finalUrl ? next : { ...next, finalUrl }
  const { finalUrl: _unsafe, ...rest } = next
  return rest
}

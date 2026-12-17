import { adapterFor } from '../domains'
import { currentComponent } from '../domains/adapter'
import type { CollectionRecord, StoredPage } from './database'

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

function rendition(name: string, value: string) {
  return variantParameters.has(name.toLowerCase()) && plainValue.test(value)
}

/** The address of an asset as it may be stored: no user info, fragment or parameter outside the allowlist. */
export function storableAddress(value: URL): URL {
  const url = new URL(value)
  url.username = ''
  url.password = ''
  url.hash = ''
  const kept = Array.from(url.searchParams).filter(([name, parameter]) =>
    rendition(name, parameter))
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

/** Only explicitly declared numeric pagination is safe to persist. Older redirects can supply an inherited query. */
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
  const pages = url.searchParams.getAll('page')
  url.search = ''
  if (pages.length === 1 && /^[1-9]\d{0,8}$/.test(pages[0])) url.searchParams.set('page', pages[0])
  return url.href
}

// The index key identifies an exact fetch. Removing an unknown parameter could silently merge two pages.
export const unsafeIndexMessage = 'Index obsahuje adresu s nepovolenými parametry. Zachovejte zálohu profilu a ověřte převod adres před aktualizací.'

export function safeIndexAddress(value: string) {
  const url = new URL(value)
  url.hash = ''
  return !url.search || storableCanonical(url.href) === url.href
}

export function checkSitemapAddresses(state: unknown) {
  if (state && typeof state === 'object' && 'sitemaps' in state && Array.isArray(state.sitemaps) &&
    state.sitemaps.some(value => typeof value === 'string' && !safeIndexAddress(value))) throw new Error(unsafeIndexMessage)
}

/**
 * A page of the Hledání index as it may be stored or transferred: its final address after a redirect and its
 * canonical address keep no token (Data Bridge keeps the query of an allowed redirect). Applied on every write,
 * on the one-time copy of AXO 0.1, in the transfer preview, export and import. The page key stays.
 */
export function storablePage(page: StoredPage): StoredPage {
  if (!safeIndexAddress(page.url)) throw new Error(unsafeIndexMessage)
  let next = page
  if (page.meta) next = { ...page, meta: page.meta.flatMap(entry => {
    if (entry.name !== 'canonical') return [entry]
    const value = storableCanonical(entry.value, page.finalUrl)
    return value ? [{ ...entry, value }] : []
  }) }
  if (page.finalUrl === undefined) return next
  const finalUrl = pageAddress(page.finalUrl)?.href
  if (finalUrl) return finalUrl === page.finalUrl ? next : { ...next, finalUrl }
  const { finalUrl: _unsafe, ...rest } = next
  return rest
}

// A live thumbnail may need a public rendition query. Never persist one or
// silently request a different image after masking a signed or unknown URL.
export function socialImage(name: string, value: string, live = false) {
  const clean = /^https?:\/\//i.test(value.trim()) && pageAddress(value)
  // #94 B1: a present value that is not an absolute web address is never reported as missing.
  // The value itself is not kept: a relative path may carry the same private parameters as any other URL.
  if (!clean) return value.trim() ? { name, content: '', exact: false, invalid: true as const } : { name, content: '', exact: false }
  if (live && name.toLowerCase() === 'og:image') {
    const url = new URL(value)
    url.hash = ''
    const safe = !url.username && !url.password && [...url.searchParams].every(([key, parameter]) =>
      rendition(key, parameter) || (key === 'field' && parameter === 'data'))
    if (safe) return { name, content: url.href, exact: true }
  }
  return { name, content: clean.href, exact: false }
}

// Also cover reads and transfers from profiles that tested an earlier candidate.
export function storedSocial(record: CollectionRecord): CollectionRecord {
  const data = record.data
  if (!data?.openGraph?.some(tag => /^og:image(?::url|:secure_url)?$/i.test(tag.name.trim()))) return record
  const openGraph = data.openGraph.map(tag => /^og:image(?::url|:secure_url)?$/i.test(tag.name.trim())
    // #94 review E: an invalid flag keeps only the flag; an imported record can carry any content or exactness with it.
    ? tag.invalid ? { name: tag.name, content: '', exact: false, invalid: true as const } : socialImage(tag.name, tag.content) : tag)
  return { ...record, data: { ...data, openGraph } }
}

export function storableCollection(record: CollectionRecord): CollectionRecord {
  record = storedSocial(record)
  if (!record.data) return record
  const { canonical, components, finalUrl } = record.data
  return { ...record, data: { ...record.data,
    ...(canonical ? { canonical: storableCanonical(canonical, finalUrl) ?? '' } : {}),
    // An archive from before #30 reads its update addresses as references (currentComponent).
    ...(components ? { components: components.map(currentComponent) } : {}),
  } }
}

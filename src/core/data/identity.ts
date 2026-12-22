import { collectionState } from '../collector/coverage'
import { adapterFor } from '../domains'
import { currentComponent } from '../domains/adapter'
import type { CollectionRecord, OccurrenceRecord, StoredPage } from './database'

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
export const secretParameter = /password|passwd|credential|secret|token|cookie|authorization|apikey|session|bearer|privatekey|signature|^auth$|^pwd$/i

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

// Structured references can describe a specific media rendition or a search
// template. A filled-in search term is never a template.
export function structuredAddress(value: string) {
  const clean = storableCanonical(value)
  if (!clean || !value.includes('?')) return clean
  const address = new URL(clean)
  for (const [key, param] of new URL(value).searchParams) {
    // 'q' can be a search term too. Only preserve numeric image settings
    // and known formats, never arbitrary strings from the rendition keys.
    if ((rendition(key, param) && (/^\d{1,5}$/.test(param) ||
        (/^(fm|format)$/i.test(key) && /^(avif|gif|jpe?g|png|svg|webp)$/i.test(param)))) ||
        (key === 'field' && param === 'data') ||
        (key === '_linka' && /^a\d{1,12}$/.test(param)) ||
        (/^(query|q|search)$/.test(key) && param === '{search_term_string}')) {
      address.searchParams.append(key, param)
    }
  }
  // URLSearchParams percent-encodes braces that have meaning to SearchAction.
  return address.href.replace(/%7Bsearch_term_string%7D/g, '{search_term_string}')
}

// The index key identifies an exact fetch. Removing an unknown parameter could silently merge two pages.
export const unsafeIndexMessage = 'Index obsahuje adresu s nepovolenými parametry. Zachovejte zálohu profilu a ověřte převod adres před aktualizací.'

export function safeIndexAddress(value: string) {
  try {
    const url = new URL(value)
    if (url.username || url.password || url.href.includes('#')) return false
    const canonical = storableCanonical(url.href)
    // The old index accepted a bare '?'. It has no parameters, but is a
    // different IndexedDB key from the same path without the delimiter.
    return !!canonical && (canonical === url.href || (!url.search && canonical + '?' === url.href))
  } catch { return false }
}

export function checkSitemapAddresses(state: unknown) {
  if (state && typeof state === 'object' && 'sitemaps' in state && Array.isArray(state.sitemaps) &&
    state.sitemaps.some(value => typeof value !== 'string' || !safeIndexAddress(value))) throw new Error(unsafeIndexMessage)
}

/**
 * A page of the Hledání index as it may be stored or transferred: its final address after a redirect and its
 * canonical address keep no token (Data Bridge keeps the query of an allowed redirect). Applied on every write,
 * on the one-time copy of AXO 0.1, in the transfer preview, export and import. The page key stays.
 */
export function normalizedPage(page: StoredPage): StoredPage {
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
  if (record.lastComplete) {
    const { lastComplete, ...rest } = record
    const kept = storedSocial(rest)
    return { ...kept, lastComplete: storedSocial({ ...rest, data: lastComplete }).data }
  }
  const data = record.data
  if (!data?.openGraph?.some(tag => /^og:image(?::url|:secure_url)?$/i.test(tag.name.trim()))) return record
  const openGraph = data.openGraph.map(tag => /^og:image(?::url|:secure_url)?$/i.test(tag.name.trim())
    // #94 review E: an invalid flag keeps only the flag; an imported record can carry any content or exactness with it.
    ? tag.invalid ? { name: tag.name, content: '', exact: false, invalid: true as const } : socialImage(tag.name, tag.content) : tag)
  return { ...record, data: { ...data, openGraph } }
}

export function normalizedCollection(record: CollectionRecord): CollectionRecord {
  if (record.lastComplete) {
    const { lastComplete, ...rest } = record
    return { ...normalizedCollection(rest), lastComplete: normalizedCollection({ ...rest, data: lastComplete }).data }
  }
  record = storedSocial(record)
  if (!record.data) return record
  const { canonical, components, finalUrl } = record.data
  return { ...record, data: { ...record.data,
    ...(canonical ? { canonical: storableCanonical(canonical, finalUrl) ?? '' } : {}),
    // An archive from before #30 reads its update addresses as references (currentComponent).
    ...(components ? { components: components.map(currentComponent) } : {}),
  } }
}

// Independent of the DB schema: earlier builds can still write the same stores.
// A failure or a transfer must never certify old data as a new collection.
export const protection = 1

export function safeFailure(message: string) {
  if (/^HTTP [1-5]\d\d$/.test(message) || [
    'Nejde o HTML stránku.', 'Zakázáno v robots.txt.', 'Mimo veřejný web www.o2.cz.',
    'Přesměrováno mimo veřejný web www.o2.cz.', 'robots.txt není dostupný, sběr je pozastaven.',
    'Stránka je příliš velká.', 'Vypršel časový limit.', 'Síťová chyba.', 'Sběr byl zastaven.',
    'AXO nemá přístup k webu www.o2.cz.', 'Stránka se změnila.',
  ].includes(message)) return message
  return 'Stránku se nepodařilo načíst.'
}

export function storablePage(input: StoredPage): StoredPage {
  const page = normalizedPage(input)
  if (page.protection === protection) return page.error ? { ...page, error: safeFailure(page.error) } : page
  // Once flattened, a section name or snippet has no recoverable provenance.
  const { url, origin, status, httpStatus, fetchedAt, finalUrl } = page
  const canonical = page.meta?.filter(m => m.name === 'canonical').map(m => ({ name: m.name, value: m.value }))
  return {
    url, origin, status: status === 'ok' ? 'pending' : status,
    ...(status === 'ok' || page.needsRefresh ? { needsRefresh: true } : {}),
    ...(httpStatus !== undefined && { httpStatus }), ...(fetchedAt !== undefined && { fetchedAt }),
    ...(finalUrl && { finalUrl }), ...(canonical?.length && { meta: canonical }),
    ...(page.error && { error: safeFailure(page.error) }),
  }
}

export function storableOccurrence(row: OccurrenceRecord): OccurrenceRecord {
  if (row.protection === protection || row.alt == null) return row
  return { ...row, alt: null }
}

// Keep the address and attempt for re-collection, never let old "complete"
// evidence compete with a protected first read, even if that read is partial.
export function readableCollection(row: CollectionRecord): CollectionRecord {
  if (row.data?.protection === protection) {
    // A complete snapshot from before the protection is never offered as history.
    if (row.lastComplete && (row.lastComplete.protection !== protection || collectionState(row.lastComplete) !== 'complete')) {
      const { lastComplete: _old, ...rest } = row
      row = rest
    }
    const safe = storedSocial(row)
    if (safe.attempt?.error) return { ...safe, attempt: { ...safe.attempt, error: safeFailure(safe.attempt.error) } }
    return safe
  }
  const { url, channel, method, attempt } = row
  // Without data only the time, outcome and the safe reason code of the attempt are kept.
  const reason = attempt.reason === 'blocked' || attempt.reason === 'access' || attempt.reason === 'error' ? attempt.reason : undefined
  return { url, channel, method, attempt: { at: attempt.at, outcome: attempt.outcome, ...(reason && { reason }) } }
}

export function storableCollection(input: CollectionRecord): CollectionRecord {
  const record = normalizedCollection(input)
  const { data } = record
  if (data?.protection === protection) return readableCollection(record)
  const safe = readableCollection(record)
  if (!data) return safe
  // Preserve safe identifiers and URL evidence in the archive, still
  // unversioned. Application readers will not present it as a valid report.
  return { ...safe, data: {
    url: safe.url, channel: safe.channel, method: safe.method, collectedAt: data.collectedAt ?? safe.attempt.at,
    reliability: 'partial', scope: data.components ? ['components'] : [],
    canonical: data.canonical ?? '', title: '', metaTitle: '', description: '',
    headings: [], structured: [], links: [], robots: [], openGraph: [],
    ...(data.finalUrl && { finalUrl: pageAddress(data.finalUrl)?.href }),
    ...(data.components && { components: data.components.map(({ tracking: _tracking, ...component }) => component) }),
  } }
}

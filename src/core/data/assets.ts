import type { PageMetadata } from '../bridge/bridge'
import { database, type AssetRecord, type OccurrenceRecord } from './database'

/**
 * Assets are unique within a domain (the host of the page they appear on). The same file used on
 * several pages, or several times on one page, is one asset with several occurrences.
 */

/**
 * Returns the identity of an asset within its domain, or undefined to leave the address out.
 * It receives the address after `storableAddress`. The default identity is that address. A domain
 * adapter (#5) may return a stable asset ID instead, so that variants of one asset count together.
 */
export type AssetIdentity = (url: URL, domain: string) => string | undefined

export const urlIdentity: AssetIdentity = (url) => url.href

// Query parameters that carry credentials or one-time signatures. They are never stored: they could
// grant access, and a rotating signature would otherwise turn one file into many assets.
const secretParameter = /token|secret|passw|session|credential|signature|jwt|api[-_]?key|hmac|^auth(orization|key)?$|[-_]auth$|^auth[-_]/i
const secretNames = new Set(['sig', 'key', 'code', 'sid', 'otp', 'hash', 'pwd'])
// Signed URL families (AWS, Google Cloud, Azure SAS, CloudFront): their companion parameters only
// describe the signature and are removed together with it.
const signedFamily = /^x-(amz|goog)-/i
const signatureCompanions = new Set(['expires', 'key-pair-id', 'policy', 'se', 'st', 'sp', 'sv', 'sr', 'spr', 'si', 'srt', 'ss',
  'skoid', 'sktid', 'skt', 'ske', 'sks', 'skv', 'sdd'])

/** The address of an asset as it may be stored: without user info, fragment and secret parameters. */
export function storableAddress(value: URL): URL {
  const url = new URL(value)
  url.username = ''
  url.password = ''
  url.hash = ''
  const names = Array.from(new Set(url.searchParams.keys()))
  const signed = names.some((name) => /^(sig|signature|x-amz-signature|x-goog-signature)$/i.test(name))
  for (const name of names) {
    const lower = name.toLowerCase()
    if (secretParameter.test(name) || secretNames.has(lower) || signedFamily.test(lower) ||
        (signed && signatureCompanions.has(lower))) url.searchParams.delete(name)
  }
  if (url.search === '?') url.search = ''
  return url
}

export function assetId(domain: string, key: string) {
  return JSON.stringify([domain, key])
}

function pageAddress(value: string) {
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

export type RecordResult = { status: 'replaced' | 'merged' | 'stale' | 'skipped'; assets: number; occurrences: number }

/**
 * Stores the images of one page capture.
 *
 * A capture replaces the occurrences of its page only when it is provably the whole page: not
 * truncated by the collection limits, and taken from an address without a query (the page key has
 * no query, so pages that differ only by their query share it). Any other capture only adds or
 * updates occurrences and never removes an existing one. A capture older than the last one applied
 * to the page is ignored, including after a complete capture with no images.
 */
export async function recordPageAssets(data: PageMetadata, capturedAt: number, identify: AssetIdentity = urlIdentity): Promise<RecordResult> {
  const page = pageAddress(data.url)
  if (!page) return { status: 'skipped', assets: 0, occurrences: 0 }
  const domain = page.hostname
  const replaces = data.truncated === false && data.hasQuery === false
  // Unknown (older Data Bridge) counts as a page with a query.
  const fromQuery = data.hasQuery !== false
  const assets = new Map<string, AssetRecord>()
  const occurrences: OccurrenceRecord[] = []
  const ordinals = new Map<string, number>()

  data.images.forEach((image, position) => {
    // An element without a source has no asset; an empty address must not resolve to the page.
    const source = typeof image.url === 'string' ? image.url.trim() : ''
    if (!source) return
    let url: URL
    try { url = new URL(source) } catch { return }
    // Inline data and blob addresses have no identity that could be shared between pages.
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return
    const address = storableAddress(url)
    const key = identify(address, domain)
    if (!key) return
    const id = assetId(domain, key)
    if (!assets.has(id)) {
      assets.set(id, { id, domain, key, type: 'image', url: address.href, firstSeenAt: capturedAt, lastSeenAt: capturedAt, source: 'dom' })
    }
    const ordinal = ordinals.get(id) ?? 0
    ordinals.set(id, ordinal + 1)
    const { visible, kind, alt, width, height, renderedWidth, renderedHeight, loading } = image
    occurrences.push({
      pageUrl: page.href, assetId: id, ordinal, position, domain, kind: kind ?? 'image', alt, fromQuery,
      ...(visible === undefined ? {} : { visible }),
      ...(width === undefined ? {} : { width }),
      ...(height === undefined ? {} : { height }),
      ...(renderedWidth === undefined ? {} : { renderedWidth }),
      ...(renderedHeight === undefined ? {} : { renderedHeight }),
      ...(loading === undefined ? {} : { loading }),
      seenAt: capturedAt, source: 'dom',
    })
  })

  const db = await database()
  return db.transaction('rw', db.assets, db.occurrences, db.captures, async (): Promise<RecordResult> => {
    const previous = await db.captures.get(page.href)
    if (previous && previous.capturedAt > capturedAt) return { status: 'stale', assets: 0, occurrences: 0 }

    const ids = Array.from(assets.keys())
    const stored = await db.assets.bulkGet(ids)
    const records = ids.map((id, index) => {
      const fresh = assets.get(id)!
      const known = stored[index]
      return known ? {
        ...known, url: fresh.url,
        firstSeenAt: Math.min(known.firstSeenAt, capturedAt), lastSeenAt: Math.max(known.lastSeenAt, capturedAt),
      } : fresh
    })

    if (replaces) {
      // Occurrences seen on a variant of the page with a query share the page key but may belong to
      // another view; a capture of the address without a query does not remove them.
      const removed = await db.occurrences.where('pageUrl').equals(page.href).filter((entry) => !entry.fromQuery).toArray()
      await db.occurrences.bulkDelete(removed.map(({ pageUrl, assetId, ordinal }): [string, string, number] => [pageUrl, assetId, ordinal]))
      await db.assets.bulkPut(records)
      await db.occurrences.bulkPut(occurrences)
      // An asset whose last occurrence is gone is removed, so the catalogue keeps no unused addresses.
      for (const id of new Set(removed.map(({ assetId }) => assetId))) {
        if (!assets.has(id) && !(await db.occurrences.where('assetId').equals(id).count())) await db.assets.delete(id)
      }
    } else {
      // Keys already confirmed on the address without a query keep that status.
      const known = await db.occurrences.bulkGet(occurrences.map(({ pageUrl, assetId, ordinal }): [string, string, number] => [pageUrl, assetId, ordinal]))
      await db.assets.bulkPut(records)
      await db.occurrences.bulkPut(occurrences.map((entry, index) => known[index]?.fromQuery === false ? { ...entry, fromQuery: false } : entry))
    }
    await db.captures.put({ pageUrl: page.href, capturedAt, mode: replaces ? 'replaced' : 'merged' })
    return { status: replaces ? 'replaced' : 'merged', assets: assets.size, occurrences: occurrences.length }
  })
}

export async function assetsOfDomain(domain: string): Promise<AssetRecord[]> {
  return (await database()).assets.where('domain').equals(domain).toArray()
}

export async function occurrencesOfAsset(id: string): Promise<OccurrenceRecord[]> {
  return (await database()).occurrences.where('assetId').equals(id).toArray()
}

export async function occurrencesOnPage(pageUrl: string): Promise<OccurrenceRecord[]> {
  const page = pageAddress(pageUrl)
  if (!page) return []
  return (await database()).occurrences.where('pageUrl').equals(page.href).sortBy('position')
}

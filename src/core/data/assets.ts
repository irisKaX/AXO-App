import type { PageMetadata } from '../bridge/bridge'
import { database, type AssetRecord, type Channel, type OccurrenceRecord } from './database'

/**
 * Evidence of assets and their occurrences.
 *
 * Assets are unique within a domain (the host of the page they appear on). The same file used on
 * several pages, or several times on one page, is one asset with several occurrences.
 *
 * Rules for occurrences (one page key = the page address without query and fragment):
 * 1. Every capture belongs to one channel: `page` when Data Bridge reports an address without a
 *    query, otherwise `variant` (a query, or an older Data Bridge that does not say). The channels
 *    are independent: a capture changes or removes occurrences of its own channel only.
 * 2. `variant` only accumulates. Variants cannot be told apart without storing the query, so no
 *    variant capture is outdated and none removes anything.
 * 3. `page` keeps one boundary per page, `replacedAt`, the time of its latest complete capture.
 *    A capture taken before `replacedAt` is ignored. Any other capture adds or refreshes its
 *    occurrences (`seenAt` only grows). A complete capture (not truncated) also removes the
 *    occurrences of the channel last seen before it and moves `replacedAt` to its time.
 *    The result does not depend on the order in which captures arrive. At equal times nothing is
 *    removed, so two captures with the same time keep the union of both.
 * 4. Assets are identified by an address without secrets (see `storableAddress`). An asset without
 *    any remaining occurrence is removed.
 */

/**
 * Returns the identity of an asset within its domain, or undefined to leave the address out.
 * It receives the address after `storableAddress`. The default identity is that address. A domain
 * adapter (#5) may return a stable asset ID instead, so that variants of one asset count together.
 */
export type AssetIdentity = (url: URL, domain: string) => string | undefined

export const urlIdentity: AssetIdentity = (url) => url.href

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

type OccurrenceKey = [string, Channel, string, number]
const keyOf = ({ pageUrl, channel, assetId, ordinal }: OccurrenceRecord): OccurrenceKey => [pageUrl, channel, assetId, ordinal]

export type RecordResult = { channel: Channel; status: 'replaced' | 'merged' | 'stale' | 'skipped'; assets: number; occurrences: number }

/** Stores the images of one page capture following the rules above. */
export async function recordPageAssets(data: PageMetadata, capturedAt: number, identify: AssetIdentity = urlIdentity): Promise<RecordResult> {
  const channel: Channel = data.hasQuery === false ? 'page' : 'variant'
  const page = pageAddress(data.url)
  if (!page) return { channel, status: 'skipped', assets: 0, occurrences: 0 }
  const complete = channel === 'page' && data.truncated === false
  const domain = page.hostname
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
      pageUrl: page.href, channel, assetId: id, ordinal, position, domain, kind: kind ?? 'image', alt,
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
    if (channel === 'page') {
      const boundary = await db.captures.get(page.href)
      if (boundary && capturedAt < boundary.replacedAt) return { channel, status: 'stale', assets: 0, occurrences: 0 }
    }

    // Add or refresh: a newer capture refreshes the details, an older one leaves them as they are.
    const known = await db.occurrences.bulkGet(occurrences.map(keyOf))
    await db.occurrences.bulkPut(occurrences.map((entry, index) => {
      const previous = known[index]
      return previous && previous.seenAt > capturedAt ? previous : entry
    }))
    const ids = Array.from(assets.keys())
    const stored = await db.assets.bulkGet(ids)
    await db.assets.bulkPut(ids.map((id, index) => {
      const fresh = assets.get(id)!
      const previous = stored[index]
      if (!previous) return fresh
      return {
        ...previous,
        url: capturedAt >= previous.lastSeenAt ? fresh.url : previous.url,
        firstSeenAt: Math.min(previous.firstSeenAt, capturedAt),
        lastSeenAt: Math.max(previous.lastSeenAt, capturedAt),
      }
    }))

    if (!complete) return { channel, status: 'merged', assets: assets.size, occurrences: occurrences.length }

    // A complete capture removes what its channel last saw before it, then moves the boundary.
    const outdated = await db.occurrences.where('[pageUrl+channel]').equals([page.href, channel])
      .filter(({ seenAt }) => seenAt < capturedAt).toArray()
    await db.occurrences.bulkDelete(outdated.map(keyOf))
    for (const id of new Set(outdated.map(({ assetId }) => assetId))) {
      if (!(await db.occurrences.where('assetId').equals(id).count())) await db.assets.delete(id)
    }
    await db.captures.put({ pageUrl: page.href, replacedAt: capturedAt })
    return { channel, status: 'replaced', assets: assets.size, occurrences: occurrences.length }
  })
}

export async function assetsOfDomain(domain: string): Promise<AssetRecord[]> {
  return (await database()).assets.where('domain').equals(domain).toArray()
}

export async function occurrencesOfAsset(id: string): Promise<OccurrenceRecord[]> {
  return (await database()).occurrences.where('assetId').equals(id).toArray()
}

/** Occurrences of both channels of a page, in capture order. */
export async function occurrencesOnPage(pageUrl: string): Promise<OccurrenceRecord[]> {
  const page = pageAddress(pageUrl)
  if (!page) return []
  return (await database()).occurrences.where('[pageUrl+channel]')
    .anyOf([[page.href, 'page'], [page.href, 'variant']]).sortBy('position')
}

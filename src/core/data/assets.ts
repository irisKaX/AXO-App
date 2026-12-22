import { collectionState, covered } from '../collector/coverage'
import type { PageMetadata } from '../bridge/bridge'
import { database, type AssetRecord, type AxoDatabase, type Channel, type OccurrenceRecord } from './database'
import { assetId, identifyAsset, pageAddress, storableAddress, protection, type AssetIdentity } from './identity'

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
 * 4. Assets are identified by their domain adapter's real ID (see src/core/domains), otherwise by an
 *    address without secrets (`storableAddress`); the asset records which. An asset without
 *    any remaining occurrence is removed.
 */

export { assetId, identifyAsset, pageAddress, storableAddress, type AssetIdentity } from './identity'


type OccurrenceKey = [string, Channel, string, number]
const keyOf = ({ pageUrl, channel, assetId, ordinal }: OccurrenceRecord): OccurrenceKey => [pageUrl, channel, assetId, ordinal]

export type RecordResult = { channel: Channel; status: 'replaced' | 'merged' | 'stale' | 'skipped'; assets: number; occurrences: number }

/** Stores the images of one page capture following the rules above. */
export async function recordPageAssets(data: PageMetadata, capturedAt: number, identify: AssetIdentity = identifyAsset): Promise<RecordResult> {
  const db = await database()
  return db.transaction('rw', db.assets, db.occurrences, db.captures, () => applyPageAssets(db, data, capturedAt, identify))
}

/** The rules above inside a running transaction that includes `assets`, `occurrences` and `captures`. */
export async function applyPageAssets(db: AxoDatabase, data: PageMetadata, capturedAt: number, identify: AssetIdentity = identifyAsset): Promise<RecordResult> {
  const channel: Channel = data.hasQuery === false ? 'page' : 'variant'
  const page = pageAddress(data.url)
  if (!page) return { channel, status: 'skipped', assets: 0, occurrences: 0 }
  const complete = channel === 'page' && collectionState(data) === 'complete' &&
    covered(data.diagnostics,'images') && covered(data.diagnostics,'backgrounds') && covered(data.diagnostics,'elements')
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
    const identity = identify(url, domain)
    if (!identity) return
    const { key, kind, source: identitySource, variant } = identity
    const id = assetId(domain, key)
    if (!assets.has(id)) {
      assets.set(id, {
        id, domain, key, identity: kind, identitySource, type: 'image', url: storableAddress(url).href,
        firstSeenAt: capturedAt, lastSeenAt: capturedAt, source: 'dom',
      })
    }
    const ordinal = ordinals.get(id) ?? 0
    ordinals.set(id, ordinal + 1)
    const { visible, global, kind: elementKind, alt, width, height, renderedWidth, renderedHeight, loading, component, componentUnverified } = image
    occurrences.push({
      protection: data.protection, pageUrl: page.href, channel, assetId: id, ordinal, position, domain, kind: elementKind ?? 'image',
      alt: data.protection === protection ? alt : null,
      ...(image.failed && { failed:true as const }),
      ...(variant === undefined ? {} : { variant }),
      ...(visible === undefined ? {} : { visible }),
      ...(global ? { global } : {}),
      ...(typeof component === 'string' && component ? { component } : componentUnverified === true ? { componentUnverified } : {}),
      ...(width === undefined ? {} : { width }),
      ...(height === undefined ? {} : { height }),
      ...(renderedWidth === undefined ? {} : { renderedWidth }),
      ...(renderedHeight === undefined ? {} : { renderedHeight }),
      ...(loading === undefined ? {} : { loading }),
      seenAt: capturedAt, source: 'dom',
    })
  })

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

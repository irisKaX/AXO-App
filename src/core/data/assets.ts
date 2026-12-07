import type { PageMetadata } from '../bridge/bridge'
import { database, type AssetRecord, type OccurrenceRecord } from './database'

/**
 * Assets are unique within a domain (the host of the page they appear on). The same file used on
 * several pages, or several times on one page, is one asset with several occurrences.
 */

/**
 * Returns the identity of an asset within its domain, or undefined to leave the address out.
 * The default identity is the address without its fragment. A domain adapter (#5) may return a
 * stable asset ID instead, so that differently sized variants of one asset are counted together.
 */
export type AssetIdentity = (url: URL, domain: string) => string | undefined

export const urlIdentity: AssetIdentity = (url) => {
  const address = new URL(url)
  address.hash = ''
  return address.href
}

export function assetId(domain: string, key: string) {
  return JSON.stringify([domain, key])
}

function pageAddress(value: string) {
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined
    url.hash = ''
    return url
  } catch {
    return undefined
  }
}

/**
 * Stores the images of one page capture. The occurrences of that page are replaced by the new
 * capture in one transaction; assets keep the time they were first seen.
 */
export async function recordPageAssets(data: PageMetadata, at = Date.now(), identify: AssetIdentity = urlIdentity) {
  const page = pageAddress(data.url)
  if (!page) return { assets: 0, occurrences: 0 }
  const domain = page.hostname
  const assets = new Map<string, AssetRecord>()
  const occurrences: OccurrenceRecord[] = []

  data.images.forEach((image, position) => {
    let url: URL
    try { url = new URL(image.url, page) } catch { return }
    // Inline data and blob addresses have no identity that could be shared between pages.
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return
    const key = identify(url, domain)
    if (!key) return
    const id = assetId(domain, key)
    url.hash = ''
    if (!assets.has(id)) {
      assets.set(id, { id, domain, key, type: 'image', url: url.href, firstSeenAt: at, lastSeenAt: at, source: 'dom' })
    }
    const { visible, kind, alt, width, height, renderedWidth, renderedHeight, loading } = image
    occurrences.push({
      pageUrl: page.href, position, assetId: id, domain, kind: kind ?? 'image', alt,
      ...(visible === undefined ? {} : { visible }),
      ...(width === undefined ? {} : { width }),
      ...(height === undefined ? {} : { height }),
      ...(renderedWidth === undefined ? {} : { renderedWidth }),
      ...(renderedHeight === undefined ? {} : { renderedHeight }),
      ...(loading === undefined ? {} : { loading }),
      seenAt: at, source: 'dom',
    })
  })

  const db = await database()
  await db.transaction('rw', db.assets, db.occurrences, async () => {
    const ids = Array.from(assets.keys())
    const stored = await db.assets.bulkGet(ids)
    const records = ids.map((id, index) => {
      const fresh = assets.get(id)!
      const known = stored[index]
      return known ? { ...known, url: fresh.url, lastSeenAt: Math.max(known.lastSeenAt, at) } : fresh
    })
    await db.occurrences.where('pageUrl').equals(page.href).delete()
    await db.assets.bulkPut(records)
    await db.occurrences.bulkAdd(occurrences)
  })
  return { assets: assets.size, occurrences: occurrences.length }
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

import Dexie, { type EntityTable, type Table } from 'dexie'
import { assetId, identifyAsset, safeIndexAddress, normalizedPage, normalizedCollection, storablePage, storableOccurrence, readableCollection, checkSitemapAddresses } from './identity'
import { migrateLegacySearch } from './legacyMigration'

/**
 * Shared local AXO database (IndexedDB through Dexie). Every module reads and writes through the
 * repositories in this folder; nothing leaves the browser. New tables are added only with a new
 * `version(n)` block, never by changing an existing one, so stored data is upgraded, not replaced.
 */

export type PageStatus = 'ok' | 'error' | 'blocked' | 'pending'
export type Section = { heading: string; level?: number; text: string }

/** A page fetched by Data Bridge and parsed from its served HTML (Web Brain / Hledání). */
export type StoredPage = {
  protection?: number
  needsRefresh?: true
  url: string
  status: PageStatus
  origin: 'sitemap' | 'custom'
  finalUrl?: string
  httpStatus?: number
  error?: string
  fetchedAt?: number
  title?: string
  /** Content parsed from the served HTML, not from the rendered page. */
  source?: 'html'
  sections?: Section[]
  layout?: string
  meta?: { name: string; value: string }[]
  headings?: { level: number; text: string }[]
  alts?: string[]
  structured?: string[]
  /** P0.3: the newest attempt to read this URL. `fetchedAt` stays the time of the content kept (the newest successful read). */
  attempt?: import('../collector/freshness').ReadAttempt
  /** P0.3: completeness of the content kept (P0.2 diagnostics of the same read). */
  completeness?: 'complete' | 'partial'
}

/** One asset per domain: the same file seen on many pages of a site is stored once. */
export type AssetRecord = {
  /** `domain` and `key` together; unique within the whole database. */
  id: string
  /** Host of the page where the asset was seen, e.g. www.o2.cz. */
  domain: string
  /** Identity of the asset within its domain: the site's own ID (`a100001`) or a normalized address. */
  key: string
  /** `real`: read by the domain adapter in the site's own ID scheme; `derived`: normalized by AXO. */
  identity: 'real' | 'derived'
  /** Where the identity comes from, e.g. `o2:url-path` or `url`. */
  identitySource: string
  type: 'image'
  /** Address it was last seen at. */
  url: string
  firstSeenAt: number
  lastSeenAt: number
  source: 'dom'
}

/**
 * Where a capture comes from. `page`: the page address without a query, as Data Bridge reports it.
 * `variant:?page=N` (P0.3): the declared numeric pagination, its own record and history.
 * `variant`: any other query or fragment, or an older Data Bridge that does not say. Such variants cannot be
 * told apart (the query is never stored): one transient record without history (src/core/collector/freshness.ts).
 * Asset occurrences use `page` and `variant` only.
 */
export type Channel = 'page' | 'variant' | `variant:?page=${number}`

/**
 * One place where an asset appears. A page may hold the same asset several times; `ordinal` counts
 * the uses of one asset on one page within one channel (0, 1, …), so a shift of other images does
 * not change the key. The two channels never change or remove each other's occurrences.
 */
export type OccurrenceRecord = {
  protection?: number
  pageUrl: string
  channel: Channel
  assetId: string
  ordinal: number
  /** Order of the element in the capture it was last seen in. */
  position: number
  /** Rendition named by the address (O2 `field`: data, data2x…); absent when the address names none. */
  variant?: string
  domain: string
  kind: 'image' | 'background'
  failed?: true
  alt: string | null
  visible?: boolean
  /** Outside the page's own content (src/core/collector/relevance.ts); kept as evidence, not presented. */
  global?: boolean
  /** #94 I12: CMS ID of the component that contains the element (PageImage `component`); absent in older records. */
  component?: string
  /** #94 I12: the component read was cut before this element; its component is unknown, not absent. */
  componentUnverified?: true
  width?: number
  height?: number
  renderedWidth?: number
  renderedHeight?: number
  loading?: 'lazy' | 'eager'
  /** Capture time (Data Bridge clock) of the latest capture that contained this occurrence. */
  seenAt: number
  source: 'dom'
}

/** State of the `page` channel of a page: time of the latest complete capture applied to it. */
export type CaptureRecord = {
  pageUrl: string
  replacedAt: number
}

export type MetaRecord = { key: string; value: unknown }

/** How the AXO Collector read a page (src/core/collector). */
export type CollectionMethod = 'rendered-dom' | 'served-html'

/**
 * The latest collected evidence of one page per method and channel, and the latest attempt to collect it.
 * `data` changes only by the rules in src/core/collector; `attempt` always records the newest attempt, so a
 * failed or partial attempt after `data` shows that the stored evidence is not current.
 */
export type CollectionRecord = {
  /** Page address without query and fragment. */
  url: string
  method: CollectionMethod
  channel: Channel
  data?: import('../collector/collector').Collection
  attempt: { at: number; outcome: 'complete' | 'partial' | 'failed'; error?: string; reason?: import('../collector/freshness').FailureReason
    coverage?: import('../collector/coverage').Areas }
  /** P0.3 (D1): the newest complete read, kept with its own time only while `data` is a newer partial read. Never merged. */
  lastComplete?: import('../collector/collector').Collection
}

export const databaseName = 'axo'

export class AxoDatabase extends Dexie {
  pages!: EntityTable<StoredPage, 'url'>
  assets!: EntityTable<AssetRecord, 'id'>
  occurrences!: Table<OccurrenceRecord, [string, Channel, string, number]>
  captures!: EntityTable<CaptureRecord, 'pageUrl'>
  meta!: EntityTable<MetaRecord, 'key'>
  collections!: Table<CollectionRecord, [string, CollectionMethod, Channel]>

  constructor() {
    super(databaseName)
    const schema = {
      pages: 'url',
      assets: 'id, domain',
      occurrences: '[pageUrl+channel+assetId+ordinal], [pageUrl+channel], assetId',
      captures: 'pageUrl',
      meta: 'key',
    }
    this.version(1).stores(schema)
    // Version 2 (#5): assets record the origin of their identity, and the domain adapter's real IDs
    // replace addresses where it recognizes them. Same tables; the data is converted, nothing is lost.
    this.version(2).stores(schema).upgrade((transaction) => upgradeIdentities(
      transaction.table('assets'), transaction.table('occurrences')))
    // Version 3 (#14): normalized page evidence of the AXO Collector. A new table only; nothing is converted.
    this.version(3).stores({ ...schema, collections: '[url+method+channel], url' })
    this.version(4).stores({}).upgrade(async tx => {
      checkSitemapAddresses((await tx.table('meta').get('search.state'))?.value)
      await tx.table<StoredPage>('pages').toCollection().modify(function (this: { value: StoredPage }, page) {
        if (safeIndexAddress(page.url)) this.value = normalizedPage(page)
      })
      await tx.table<CollectionRecord>('collections').toCollection().modify(function (this: { value: CollectionRecord }, record) { this.value = normalizedCollection(record) })
    })
  }
}

type OccurrenceKey = [string, Channel, string, number]

/**
 * Gives every stored asset its identity under the current rules. Assets that now share an identity
 * (e.g. one O2 file reached by two paths) are merged; their occurrences move to the merged asset and
 * are renumbered per page and channel, so every earlier occurrence remains.
 */
async function upgradeIdentities(assets: Table<AssetRecord, string>, occurrences: Table<OccurrenceRecord, OccurrenceKey>) {
  const stored = await assets.toArray()
  const moved = new Map<string, string>()
  const merged = new Map<string, AssetRecord>()
  for (const asset of stored) {
    let identity
    try { identity = identifyAsset(new URL(asset.url), asset.domain) } catch { identity = undefined }
    const next = identity
      ? { key: identity.key, identity: identity.kind, identitySource: identity.source }
      : { key: asset.key, identity: 'derived' as const, identitySource: 'url' }
    const id = assetId(asset.domain, next.key)
    if (id !== asset.id) moved.set(asset.id, id)
    const previous = merged.get(id)
    merged.set(id, previous ? {
      ...previous,
      url: asset.lastSeenAt > previous.lastSeenAt ? asset.url : previous.url,
      firstSeenAt: Math.min(previous.firstSeenAt, asset.firstSeenAt),
      lastSeenAt: Math.max(previous.lastSeenAt, asset.lastSeenAt),
    } : { ...asset, id, ...next })
  }
  await assets.clear()
  await assets.bulkAdd(Array.from(merged.values()))
  if (!moved.size) return

  const affected = await occurrences.where('assetId').anyOf([...moved.keys(), ...new Set(moved.values())]).toArray()
  await occurrences.bulkDelete(affected.map(({ pageUrl, channel, assetId: id, ordinal }): OccurrenceKey => [pageUrl, channel, id, ordinal]))
  const groups = new Map<string, OccurrenceRecord[]>()
  for (const entry of affected) {
    const target = moved.get(entry.assetId) ?? entry.assetId
    const group = `${entry.pageUrl} ${entry.channel} ${target}`
    groups.set(group, [...(groups.get(group) ?? []), { ...entry, assetId: target }])
  }
  const renumbered = Array.from(groups.values()).flatMap((group) => group
    .sort((left, right) => left.position - right.position || left.ordinal - right.ordinal)
    .map((entry, ordinal) => ({ ...entry, ordinal })))
  await occurrences.bulkAdd(renumbered)
}

let ready: Promise<AxoDatabase> | undefined

/** Opens the database once per page and completes the one-time migration of older stores first. */
export function database(): Promise<AxoDatabase> {
  ready ??= (async () => {
    const db = new AxoDatabase()
    await db.open()
    // Quarantine legacy text on every read, including direct table queries
    // (Inspector history, Preflight). Leave the source intact for rollback.
    // An unsafe key cannot be rewritten without changing the fetch or
    // colliding with another row. Leave it in place, invisible to readers.
    db.pages.hook('reading', row => row && safeIndexAddress(row.url) ? storablePage(row) : undefined)
    db.collections.hook('reading', row => row && readableCollection(row))
    db.occurrences.hook('reading', row => row && storableOccurrence(row))
    await migrateLegacySearch(db)
    return db
  })()
  // A failed open or migration is retried on the next call instead of being remembered.
  ready.catch(() => { ready = undefined })
  return ready
}

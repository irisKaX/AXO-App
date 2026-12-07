import Dexie, { type EntityTable, type Table } from 'dexie'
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
}

/** One asset per domain: the same file seen on many pages of a site is stored once. */
export type AssetRecord = {
  /** `domain` and `key` together; unique within the whole database. */
  id: string
  /** Host of the page where the asset was seen, e.g. www.o2.cz. */
  domain: string
  /** Identity of the asset within its domain (normalized URL, or a domain asset ID). */
  key: string
  type: 'image'
  /** Address it was last seen at. */
  url: string
  firstSeenAt: number
  lastSeenAt: number
  source: 'dom'
}

/**
 * Where a capture comes from. `page`: the page address without a query, as Data Bridge reports it.
 * `variant`: an address with a query, or an older Data Bridge that does not say. Variants share the
 * page key (the query is never stored), so they cannot be told apart and are kept as separate evidence.
 */
export type Channel = 'page' | 'variant'

/**
 * One place where an asset appears. A page may hold the same asset several times; `ordinal` counts
 * the uses of one asset on one page within one channel (0, 1, …), so a shift of other images does
 * not change the key. The two channels never change or remove each other's occurrences.
 */
export type OccurrenceRecord = {
  pageUrl: string
  channel: Channel
  assetId: string
  ordinal: number
  /** Order of the element in the capture it was last seen in. */
  position: number
  domain: string
  kind: 'image' | 'background'
  alt: string | null
  visible?: boolean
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

export const databaseName = 'axo'

export class AxoDatabase extends Dexie {
  pages!: EntityTable<StoredPage, 'url'>
  assets!: EntityTable<AssetRecord, 'id'>
  occurrences!: Table<OccurrenceRecord, [string, Channel, string, number]>
  captures!: EntityTable<CaptureRecord, 'pageUrl'>
  meta!: EntityTable<MetaRecord, 'key'>

  constructor() {
    super(databaseName)
    this.version(1).stores({
      pages: 'url',
      assets: 'id, domain',
      occurrences: '[pageUrl+channel+assetId+ordinal], [pageUrl+channel], assetId',
      captures: 'pageUrl',
      meta: 'key',
    })
  }
}

let ready: Promise<AxoDatabase> | undefined

/** Opens the database once per page and completes the one-time migration of older stores first. */
export function database(): Promise<AxoDatabase> {
  ready ??= (async () => {
    const db = new AxoDatabase()
    await db.open()
    await migrateLegacySearch(db)
    return db
  })()
  // A failed open or migration is retried on the next call instead of being remembered.
  ready.catch(() => { ready = undefined })
  return ready
}

import { collectionState, covered, measured, unsupported } from './coverage'
import { channelOf, failureReason, hasHistory, renderedChannel } from './freshness'
import type { PageMetadata } from '../bridge/bridge'
import type { FetchedPage } from '../bridge/sitePages'
import { applyPageAssets, pageAddress } from '../data/assets'
import {
  database, type AssetRecord, type AxoDatabase, type Channel, type CollectionMethod, type CollectionRecord,
  type OccurrenceRecord, type StoredPage,
} from '../data/database'
import type { ComponentIdentity } from '../domains/adapter'
import { protection, safeFailure, storablePage, storableCanonical, storedSocial } from '../data/identity'
import { adapterFor } from '../domains'
import { componentsOf } from '../domains/inspect'
import { publicUrls } from './privacy'
import { readStructured } from './structured'
import { parsePage, servedDocument, servedFields } from './html'
import { contentImageUrlCount } from '../data/imageWorkspace'
import { isPageContent } from './relevance'

/**
 * AXO Collector: one shared service that turns what Data Bridge reads into stored page evidence.
 * Collect once, store together, use many times. It sends no requests of its own: it records what
 * the user's actions in AXO already read through Data Bridge, so web access and its removal stay
 * as approved, and nothing leaves the browser.
 *
 * Two sources, one result (`Collection`):
 * - `rendered-dom`: the rendered page of a selected tab or a URL opened in a temporary tab
 *   (`AXO_METADATA`, extension/collect.js). Images become domain assets and their occurrences
 *   (src/core/data/assets.ts) in the same transaction.
 * - `served-html`: a page as served, fetched without running it (`AXO_SITE_FETCH`, public www.o2.cz).
 *   It also feeds the full-text index of Hledání (`pages`). Components are identified by the domain
 *   adapter's rules; images are listed by their ALT only and are not stored as assets.
 * A field a source does not provide is missing from `scope`, never reported as empty.
 *
 * Evidence per page, method and channel (`page`: address without a query; `variant:?page=N`: a declared
 * pagination; `variant`: any other or unknown variant, without history, see freshness.ts), following `nextRecord`:
 * 1. `attempt` is always the newest attempt, also a failed or partial one. At the same time the less
 *    favourable outcome wins (failed, then partial, then complete), so a failure is never hidden.
 * 2. (P0.3, D1) `data` is the newest successful read, also a partial one; at the same time a complete read wins.
 *    A failed attempt never removes data. `lastComplete` keeps the newest complete read with its own time while
 *    `data` is a newer partial one; reads are never merged. The result does not depend on arrival order.
 * 3. `current` (readPage) is true only when the newest attempt is the stored data itself (same time and
 *    outcome); otherwise the data is older than what AXO last tried to read and is not presented as fresh.
 * Hledání stores a served page's content in `pages` only when the evidence takes it (rule 2), so both agree; the
 * index row also carries the newest attempt.
 * Asset occurrences keep their own rules: the `page` channel holds the current evidence, `variant`
 * only accumulates (historical evidence).
 */

export type { CollectionMethod, CollectionRecord }

export type Field = 'metadata' | 'headings' | 'links' | 'openGraph' | 'structured' | 'images' | 'alts' | 'components' | 'controls' | 'offers'
type Pair = { name: string; content: string; exact?: boolean; invalid?: true }

export type Collection = {
  protection?: number
  /** Page address without query and fragment. */
  url: string
  method: CollectionMethod
  channel: Channel
  collectedAt: number
  /** `partial`: an extraction limit cut a list or a text; what is present is real but not everything. */
  reliability: 'complete' | 'partial'
  /** The fields this source provides. */
  scope: Field[]
  title: string
  metaTitle: string
  description: string
  canonical: string
  robots: Pair[]
  headings: PageMetadata['headings']
  diagnostics?: PageMetadata['diagnostics']
  linkDetails?: PageMetadata['linkDetails']
  otherLinks?: PageMetadata['otherLinks']
  links: string[]
  openGraph: Pair[]
  /** JSON-LD blocks as JSON, without secret-looking keys and parameters. */
  structured: string[]
  /** rendered-dom: image elements stored as asset occurrences of this page (readPage). */
  images?: number
  /** rendered-dom: of `images`, those in the page's own content (relevance.ts); absent in older evidence. */
  contentImages?: number
  contentImageUrls?: number
  /** served-html: ALT texts of images in the HTML. */
  alts?: string[]
  /** served-html: components under the domain adapter's rules, with real, derived or unknown identity. */
  components?: (ComponentIdentity & { type?: string })[]
  /** rendered-dom (#94 I12): the stored occurrences of this read carry their component link; absent in older evidence. */
  imageComponents?: true
  /** rendered-dom (#74): buttons and button-like elements, read only; absent in older evidence. */
  controls?: PageMetadata['controls']
  /** rendered-dom (#74): visible tariff/offer cards as read (structuredDataAnalysis.ts pairs them with JSON-LD). */
  offerCards?: PageMetadata['offerCards']
  /** served-html (#74): X-Robots-Tag, '' when read and absent; undefined when the bridge or source does not provide it. */
  robotsHeader?: string
  /** served-html: final address after redirects and the HTTP status. */
  finalUrl?: string
  httpStatus?: number
}

type Attempt = CollectionRecord['attempt']
type Key = Pick<CollectionRecord, 'url' | 'method' | 'channel'>

/** Whether `next` replaces the stored data (rule 2): the newer read; at the same time a complete one. */
function better(next: Collection, stored: Collection) {
  if (next.collectedAt !== stored.collectedAt) return next.collectedAt > stored.collectedAt
  return next.reliability === 'complete' || stored.reliability !== 'complete'
}

const severity = { failed: 2, partial: 1, complete: 0 } as const

/** Whether `next` is the newest attempt (rule 1). */
function newer(next: Attempt, stored: Attempt) {
  return next.at !== stored.at ? next.at > stored.at : severity[next.outcome] >= severity[stored.outcome]
}

/** The stored evidence after one more attempt (rules 1 and 2); pure, so its order independence is testable. */
export function nextRecord(previous: CollectionRecord | undefined, key: Key, attempt: Attempt, data?: Collection): CollectionRecord {
  const kept = data && (!previous?.data || better(data, previous.data)) ? data : previous?.data
  let latest = !previous || newer(attempt, previous.attempt) ? attempt : previous.attempt
  // A complete and a partial read at the same time: the kept data decides, so the attempt never contradicts it.
  if (kept && latest.outcome !== 'failed' && latest.at === kept.collectedAt && latest.outcome !== kept.reliability) {
    latest = [attempt, previous?.attempt].find(a => a?.at === kept.collectedAt && a.outcome === kept.reliability) ??
      { at: kept.collectedAt, outcome: kept.reliability }
  }
  // The newest provably complete read older than the kept data (P0.2 scope, not only an old reliability flag);
  // dropped once the kept data is complete itself.
  const complete = kept?.reliability === 'partial' ? [previous?.lastComplete, previous?.data, data]
    .filter((c): c is Collection => !!c && c !== kept && c.reliability === 'complete' && collectionState(c) === 'complete' &&
      c.collectedAt < kept.collectedAt)
    .sort((a, b) => b.collectedAt - a.collectedAt)[0] : undefined
  return { url: key.url, method: key.method, channel: key.channel, ...(kept ? { data: kept } : {}), attempt: latest,
    ...(complete ? { lastComplete: complete } : {}) }
}

/** Rule 3: the newest attempt delivered the stored data. */
export function isCurrent({ data, attempt }: CollectionRecord) {
  return Boolean(data) && attempt.outcome !== 'failed' && attempt.at === data!.collectedAt && attempt.outcome === data!.reliability
}

async function store(db: AxoDatabase, key: Key, attempt: Attempt, data?: Collection) {
  // An unknown variant proves no identity: its record is transient and never mixes with an earlier read.
  const previous = hasHistory(key.channel) ? await db.collections.get([key.url, key.method, key.channel]) : undefined
  // A better, older snapshot may win. Keep the scope of the last attempt separate from its evidence.
  if (attempt.outcome === 'partial' && data?.diagnostics?.coverage) attempt.coverage = data.diagnostics.coverage
  const record = nextRecord(previous, key, attempt, data)
  const sanitized = storedSocial(record)
  await db.collections.put(sanitized)
  return { record: sanitized, taken: !!data && record.data === data }
}

/** Records a rendered page read by Data Bridge: normalized evidence and its image assets, in one transaction. */
export async function collectRendered(data: PageMetadata, capturedAt: number) {
  if (data.protection !== protection) return undefined
  const page = pageAddress(data.url)
  if (!page) return undefined
  const channel = renderedChannel(data)
  const reliability = collectionState(data) === 'complete' ? 'complete' : 'partial'
  const collection: Collection = {
    protection, url: page.href, method: 'rendered-dom', channel, collectedAt: capturedAt, reliability,
    scope: ['metadata', 'headings', 'links', 'openGraph', 'structured', 'images', ...(data.components ? ['components' as const] : []),
      ...(data.controls ? ['controls' as const] : []), ...(data.offerCards ? ['offers' as const] : [])],
    ...(data.components ? { components: data.components } : {}),
    ...(data.controls ? { controls: data.controls } : {}),
    ...(data.imageComponents ? { imageComponents: true as const } : {}),
    ...(data.offerCards ? { offerCards: data.offerCards } : {}),
    title: data.title, metaTitle: data.metaTitle, description: data.description, canonical: storableCanonical(data.canonical) ?? '',
    robots: data.robots, headings: data.headings, links: data.links, linkDetails: data.linkDetails, otherLinks: data.otherLinks, openGraph: data.openGraph, structured: data.structured,
    images: data.images.length, contentImageUrls: contentImageUrlCount(data), contentImages: data.images.filter(isPageContent).length, diagnostics: data.diagnostics,
  }
  const db = await database()
  return db.transaction('rw', [db.assets, db.occurrences, db.captures, db.collections], async () => {
    const assets = await applyPageAssets(db, data, capturedAt)
    const { record } = await store(db, { url: page.href, method: 'rendered-dom', channel }, { at: capturedAt, outcome: reliability }, collection)
    return { record, assets }
  })
}

/**
 * Records an attempt that delivered nothing on evidence stored before: the data stays and is no longer
 * current. A page without stored evidence gets no record, so pages AXO could not read leave no trace.
 * The channel is that of the requested address (`channel` when the caller knows it better, e.g. a tab whose
 * query is redacted). An unknown variant cannot be attributed and records nothing. For Hledání the index row of
 * the exact address gets the attempt too; the updated row is returned.
 */
export async function recordFailure(address: string, method: CollectionMethod, error: string, at = Date.now(), channel?: Channel) {
  const page = pageAddress(address)
  const target = channel ?? channelOf(address)
  if (!page || !hasHistory(target)) return undefined
  const message = safeFailure(error)
  const attempt: Attempt = { at, outcome: 'failed', error: message, reason: failureReason(error) }
  const db = await database()
  return db.transaction('rw', db.collections, db.pages, async () => {
    const previous = await db.collections.get([page.href, method, target])
    if (previous) await db.collections.put(storedSocial(nextRecord(previous, previous, attempt)))
    if (method !== 'served-html') return undefined
    const row = await db.pages.get(address)
    if (row?.status !== 'ok' || (row.attempt && row.attempt.at > at)) return undefined
    const next = storablePage({ ...row, attempt: { at, outcome: 'failed', error: message, reason: attempt.reason } })
    await db.pages.put(next)
    return next
  })
}

export type ServedOutcome = { page: FetchedPage } | { error: string; status: 'blocked' | 'error'; httpStatus?: number }

/**
 * Records a page fetched as served HTML for Hledání and the shared evidence. A failed fetch never replaces
 * content collected before: the stored page keeps it and the evidence shows the failed attempt.
 * Returns the page as stored in the index.
 */
export async function collectServed(url: string, origin: StoredPage['origin'], outcome: ServedOutcome, at = Date.now()): Promise<StoredPage> {
  let fresh: StoredPage
  let collection: Collection | undefined
  let error = ''
  if ('page' in outcome && /html/.test(outcome.page.contentType)) {
    const { finalUrl, status } = outcome.page
    const document = servedDocument(outcome.page.body)
    const graph = readStructured(document)
    const { truncated, ...fields } = servedFields(document, finalUrl, graph)
    // Relative addresses (canonical) resolve against the page address, never against a redirect's query.
    const parsed = parsePage(document, pageAddress(finalUrl)?.href ?? finalUrl, graph)
    const host = new URL(finalUrl).hostname
    const components = componentsOf(document, host)
    fields.diagnostics.coverage.components = adapterFor(host)?.componentRules ? measured(components.length) : unsupported
    // The canonical was resolved against the page address, so its query is the page's own declaration (e.g.
    // `?page=2`): with the final address already clean, storablePage keeps it and drops only secret parameters.
    fresh = { url, origin, status: 'ok', source: 'html', finalUrl: pageAddress(finalUrl)?.href ?? finalUrl, httpStatus: status, fetchedAt: at, ...parsed,
      attempt: { at, outcome: truncated ? 'partial' : 'complete' }, completeness: truncated ? 'partial' : 'complete' }
    collection = {
      protection, url: '', method: 'served-html', channel: 'page', collectedAt: at, reliability: truncated ? 'partial' : 'complete',
      scope: ['metadata', 'headings', 'links', 'openGraph', 'structured', 'alts', ...(components.length ? ['components' as const] : [])],
      // The final address may carry a query after a redirect (e.g. a token): evidence keeps the page address only.
      ...fields, alts: parsed.alts ?? [],
      ...(typeof outcome.page.robotsHeader === 'string' ? { robotsHeader: publicUrls(outcome.page.robotsHeader) } : {}), ...(components.length ? { components } : {}), finalUrl: pageAddress(finalUrl)?.href ?? '', httpStatus: status,
    }
  } else if ('page' in outcome) {
    error = 'Nejde o HTML stránku.'
    fresh = { protection, url, origin, status: 'error', httpStatus: outcome.page.status, fetchedAt: at, error,
      attempt: { at, outcome: 'failed', error, reason: 'error' } }
  } else {
    error = safeFailure(outcome.error)
    const reason = outcome.status === 'blocked' ? 'blocked' : failureReason(outcome.error)
    fresh = { protection, url, origin, status: outcome.status, httpStatus: outcome.httpStatus, fetchedAt: at, error,
      attempt: { at, outcome: 'failed', error, reason } }
  }

  fresh = storablePage(fresh)
  const page = pageAddress(url)
  const channel = channelOf(url)
  const db = await database()
  return db.transaction('rw', db.pages, db.collections, async () => {
    const previous = await db.pages.get(url)
    let taken = Boolean(collection)
    let latest: Attempt = fresh.attempt!
    if (page) {
      const key = { url: page.href, method: 'served-html' as const, channel }
      const data = collection && { ...collection, url: page.href, channel }
      const result = await store(db, key, fresh.attempt!.outcome === 'failed' ? { ...fresh.attempt!, error } : { at, outcome: data!.reliability }, data)
      taken = result.taken
      latest = result.record.attempt
    }
    // The index keeps the last usable content unless the evidence took the new read (rule 2). Its state, reason and
    // time follow the winning attempt only: a late answer older than the row's attempt changes nothing, with or
    // without usable data. A row from before P0.3 has no attempt; its read time stands for it.
    const usable = previous?.status === 'ok' && previous.protection === protection && !previous.needsRefresh
    const before = previous?.attempt ?? (previous?.fetchedAt !== undefined && previous.status !== 'pending'
      ? { at: previous.fetchedAt, outcome: previous.status === 'ok' ? 'complete' as const : 'failed' as const } : undefined)
    const wins = !before || newer(fresh.attempt!, before)
    const { coverage: _coverage, ...attempt } = latest
    const stored = taken ? storablePage({ ...fresh, attempt })
      : !wins ? previous!
      : usable ? storablePage({ ...previous, attempt })
      : storablePage({ ...fresh, attempt })
    await db.pages.put(stored)
    return stored
  })
}

export type PageEvidence = {
  url: string
  /** Evidence per method and channel; `current` is false when a newer attempt did not replace the data. */
  collections: (CollectionRecord & { current: boolean })[]
  /** Image occurrences of both channels in capture order, and their assets. */
  occurrences: OccurrenceRecord[]
  assets: AssetRecord[]
}

/** Everything AXO has collected about one page, read in one transaction. */
export async function readPage(address: string): Promise<PageEvidence | undefined> {
  const page = pageAddress(address)
  if (!page) return undefined
  const db = await database()
  return db.transaction('r', [db.collections, db.occurrences, db.assets], async () => {
    const records = await db.collections.where('url').equals(page.href).toArray()
    const occurrences = await db.occurrences.where('[pageUrl+channel]')
      .anyOf([[page.href, 'page'], [page.href, 'variant']]).sortBy('position')
    const ids = Array.from(new Set(occurrences.map(({ assetId }) => assetId)))
    const assets = (await db.assets.bulkGet(ids)).filter((asset): asset is AssetRecord => Boolean(asset))
    return {
      url: page.href, occurrences, assets,
      collections: records.map(record => {
        const safe = storedSocial(record)
        const d = safe.data
        // Older rendered captures omitted empty arrays, but recorded the successful read in scope.
        if (d?.method === 'rendered-dom' && covered(d.diagnostics,'offers') &&
            d.offerCards === undefined && d.scope?.includes('offers')) {
          return { ...safe, data: { ...d, offerCards: [] }, current: isCurrent(record) }
        }
        return { ...safe, current: isCurrent(record) }
      }),
    }
  })
}

/**
 * The image occurrences of one stored read. Occurrences keep the asset rules' channels (`page` or `variant`); all
 * variants of a page, `?page=N` included, share `variant`, so a read is attributed by its time. When another variant
 * read has the same time, or a later read moved shared occurrences, the attribution is not provable: the list is
 * then reported unavailable, never as an empty (zero) result.
 */
export function captureOccurrences(evidence: PageEvidence, record: PageEvidence['collections'][number], d: Collection) {
  const shared = record.channel !== 'page'
  const channelOccurrences = evidence.occurrences.filter(o => o.channel === (shared ? 'variant' : 'page'))
  const occurrences = channelOccurrences.filter(o => o.seenAt === d.collectedAt)
  const collision = shared && evidence.collections.some(r => r.method === 'rendered-dom' && r.channel !== 'page' &&
    r.channel !== record.channel && r.data?.collectedAt === d.collectedAt)
  const occurrencesAvailable = !collision && (occurrences.length === d.images ||
    (record.current && !channelOccurrences.some(o => o.seenAt > d.collectedAt)))
  return { occurrences, occurrencesAvailable }
}

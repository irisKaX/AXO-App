import type { Channel, CollectionRecord, StoredPage } from '../data/database'
import { protection, storableCanonical } from '../data/identity'
import { hasUrlVariant } from '../../../extension/protocol.js'

/**
 * P0.3: one interpretation of "how fresh is this result" for the Collector, Hledání, CSV, Inspector and Dashboard.
 *
 * Identity (D4): a page is its address plus a variant. Only an explicitly declared numeric pagination `?page=N`
 * is a known variant with its own record and history. Any other query or fragment is `unknown`: it may share one
 * transient record (channel `variant`), but proves no identity, keeps no history and never confirms another URL.
 *
 * Time (D1, D3): `data` is the newest successful read, also a partial one; a failure never removes it. Its age and
 * the newest attempt are separate facts and shown separately. Nothing expires by time: a successful read only says
 * what the page looked like when it was read.
 */
export type Freshness = 'current' | 'stale' | 'none' | 'pending'
export type FailureReason = 'blocked' | 'access' | 'error'
export type ReadAttempt = { at: number; outcome: 'complete' | 'partial' | 'failed'; reason?: FailureReason; error?: string }

const pagination = /^\?page=[1-9]\d{0,8}$/

/** The known variant of an exact address: '' (none), '?page=N', or undefined when it cannot be named safely. */
export function variantOf(address: string): '' | `?page=${number}` | undefined {
  let url: URL
  try { url = new URL(address) } catch { return undefined }
  if (!hasUrlVariant(url)) return ''
  const declared = storableCanonical(url.href)
  const search = declared ? new URL(declared).search : ''
  // Only the declared pagination itself, nothing else in the address (no other parameter, no fragment).
  return !url.hash && search && url.search === search && pagination.test(search) ? search as `?page=${number}` : undefined
}

export function channelFor(variant: string | undefined): Channel {
  return variant === '' ? 'page' : variant && pagination.test(variant) ? `variant:${variant}` as Channel : 'variant'
}

/** Channel of an exact address (Hledání, a URL opened by AXO). */
export const channelOf = (address: string) => channelFor(variantOf(address))

/** Channel of a rendered read: the bridge reports whether there was a variant and, if safe, the pagination itself. */
export function renderedChannel(data: { hasQuery?: boolean; pageVariant?: string }): Channel {
  if (data.hasQuery === false) return 'page'
  return channelFor(data.pageVariant && pagination.test(data.pageVariant) ? data.pageVariant : undefined)
}

/** Unknown variants have no identity, so they keep no history and are never attributed to an address. */
export const hasHistory = (channel: Channel) => channel !== 'variant'

const failure: Record<string, FailureReason> = {
  'Zakázáno v robots.txt.': 'blocked', 'Mimo veřejný web www.o2.cz.': 'blocked',
  'Přesměrováno mimo veřejný web www.o2.cz.': 'blocked',
  // A temporarily unavailable robots.txt is no block: the next attempt starts by reading robots.txt again.
  'robots.txt není dostupný, sběr je pozastaven.': 'error',
  'AXO nemá přístup k webu www.o2.cz.': 'access', 'Sběr zastaven: AXO už nemá přístup k webu www.o2.cz.': 'access',
}
export const failureReason = (message: string): FailureReason => failure[message] ?? (message.startsWith('robots.txt') ? 'blocked' : 'error')

/** A record of one channel: current, older data after a newer failed attempt, or never read successfully. */
export function recordFreshness(record?: Pick<CollectionRecord, 'data' | 'attempt'>): Freshness {
  if (!record) return 'pending'
  const { data, attempt } = record
  if (!data) return 'none'
  return attempt.outcome !== 'failed' && attempt.at === data.collectedAt && attempt.outcome === data.reliability ? 'current' : 'stale'
}

/**
 * A row of the Hledání index. A row from before P0.3 without an attributable attempt (see loadPages) cannot prove it
 * is current: it counts as older data with an unverified attempt, so a zero result is limited and it can be refreshed.
 */
export function pageFreshness(page: StoredPage): Freshness {
  if (page.status === 'pending' || page.needsRefresh) return 'pending'
  if (page.status !== 'ok') return 'none'
  const attempt = page.attempt
  return attempt && attempt.outcome !== 'failed' && attempt.at === page.fetchedAt &&
    (!page.completeness || attempt.outcome === page.completeness) ? 'current' : 'stale'
}

/** Searchable content: the last usable data, current or older. */
export const searchable = (page: StoredPage) => page.protection === protection && page.status === 'ok' && !page.needsRefresh

/** A block (robots.txt, outside the public web) is respected: such a URL is not offered for collection. */
export function blocked(page: StoredPage) {
  return page.status === 'blocked' || page.attempt?.reason === 'blocked'
}

export type CollectAction = 'pending' | 'stale' | 'failed' | 'all'
export const actionLabels: Record<CollectAction, string> = {
  pending: 'Sbírat neprohledané', stale: 'Obnovit starší data', failed: 'Opakovat neúspěšné', all: 'Obnovit vše',
}

/** D2: the URLs one action collects. Current partial results are refreshed by "Obnovit vše". */
export function eligible(page: StoredPage, action: CollectAction) {
  if (blocked(page)) return false
  const state = pageFreshness(page)
  return action === 'all' || (action === 'pending' ? state === 'pending' : action === 'stale' ? state === 'stale' : state === 'none')
}

/** Each URL once, by its state. `partial` counts current or older data that is incomplete. */
export function indexCounts(pages: StoredPage[]) {
  const counts = { total: pages.length, current: 0, stale: 0, none: 0, blocked: 0, pending: 0, partial: 0 }
  for (const page of pages) {
    const state = pageFreshness(page)
    if (state === 'none') counts[page.status === 'blocked' ? 'blocked' : 'none']++
    else counts[state]++
    if ((state === 'current' || state === 'stale') && page.completeness === 'partial') counts.partial++
  }
  return counts
}

export const freshnessLabel: Record<Freshness, string> = {
  current: 'Data z posledního pokusu', stale: 'Starší data', none: 'Nedostupné', pending: 'Nenačteno',
}

const reasonLabel: Record<FailureReason, string> = { blocked: 'blokováno', access: 'bez přístupu', error: 'sběr selhal' }

export function attemptLabel(attempt: ReadAttempt) {
  return attempt.outcome === 'failed' ? reasonLabel[attempt.reason ?? failureReason(attempt.error ?? '')]
    : attempt.outcome === 'partial' ? 'částečná data' : 'úplná data'
}

export const when = (at: number) => new Date(at).toLocaleString('cs')

/** D3: the age of the data and the newest attempt, as separate facts. */
export function attemptText(attempt?: ReadAttempt) {
  return attempt ? 'Poslední pokus ' + when(attempt.at) + ' · ' + attemptLabel(attempt) : 'Poslední pokus neověřen (data před P0.3)'
}

import { collectionState } from '../collector/coverage'
import { channelOf, hasHistory } from '../collector/freshness'
import { pageAddress, storablePage } from './identity'
import { database, type Channel, type StoredPage } from './database'
import { searchStateKey } from './legacyMigration'

export type { PageStatus, Section, StoredPage } from './database'
export { storablePage } from './identity'

export type SearchState = { sitemapsReadAt?: number; sitemaps?: string[]; updatedAt?: number }

export async function loadPages(onOmitted?: (count: number) => void): Promise<StoredPage[]> {
  const db = await database()
  const rows = await db.pages.toArray()
  const pages = rows.filter(Boolean)
  onOmitted?.(rows.length - pages.length)
  // P0.3: a row from before P0.3 has no attempt. Take it from the served-HTML evidence of the same exact address
  // when that evidence provably holds this very read; otherwise the attempt stays unverified (pageFreshness).
  const legacy = pages.filter(page => page.status === 'ok' && !page.attempt && page.fetchedAt !== undefined &&
    pageAddress(page.url) && hasHistory(channelOf(page.url)))
  if (legacy.length) {
    const records = await db.collections.bulkGet(legacy.map(page =>
      [pageAddress(page.url)!.href, 'served-html', channelOf(page.url)] as [string, 'served-html', Channel]))
    legacy.forEach((page, index) => {
      const record = records[index]
      if (!record?.data || record.data.collectedAt !== page.fetchedAt || record.attempt.at < page.fetchedAt!) return
      const { coverage: _coverage, ...attempt } = record.attempt
      const state = collectionState(record.data)
      page.attempt = attempt
      if (!page.completeness && (state === 'complete' || state === 'partial')) page.completeness = state
    })
  }
  return pages
}

/** Adds new URLs. A row already stored (e.g. collected meanwhile in another AXO tab) is never overwritten. */
export async function savePages(pages: StoredPage[]) {
  const db = await database()
  await db.transaction('rw', db.pages, async () => {
    const stored = await db.pages.bulkGet(pages.map(page => page.url))
    const added = pages.filter((_, index) => !stored[index]).map(storablePage)
    if (added.length) await db.pages.bulkAdd(added)
  })
}

/**
 * Removes stored pages, their served-HTML evidence and the sitemap state. Assets, occurrences, rendered-page
 * evidence and migration records stay.
 */
export async function clearPages() {
  const db = await database()
  await db.transaction('rw', db.pages, db.meta, db.collections, async () => {
    await db.pages.clear()
    await db.meta.delete(searchStateKey)
    await db.collections.filter(({ method }) => method === 'served-html').delete()
  })
}

export async function loadState(): Promise<SearchState> {
  const record = await (await database()).meta.get(searchStateKey)
  return (record?.value as SearchState | undefined) ?? {}
}

export async function saveState(state: SearchState) {
  await (await database()).meta.put({ key: searchStateKey, value: state })
}

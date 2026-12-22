import { storablePage } from './identity'
import { database, type StoredPage } from './database'
import { searchStateKey } from './legacyMigration'

export type { PageStatus, Section, StoredPage } from './database'
export { storablePage } from './identity'

export type SearchState = { sitemapsReadAt?: number; sitemaps?: string[]; updatedAt?: number }

export async function loadPages(onOmitted?: (count: number) => void): Promise<StoredPage[]> {
  const rows = await (await database()).pages.toArray()
  const pages = rows.filter(Boolean)
  onOmitted?.(rows.length - pages.length)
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

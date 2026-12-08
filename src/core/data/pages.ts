import { pageAddress } from './assets'
import { database, type StoredPage } from './database'
import { searchStateKey } from './legacyMigration'

export type { PageStatus, Section, StoredPage } from './database'

export type SearchState = { sitemapsReadAt?: number; sitemaps?: string[]; updatedAt?: number }

/**
 * A page as it may be stored or transferred: the final address after a redirect keeps no query, user info or
 * fragment, which may hold a token (Data Bridge keeps the query of an allowed redirect). The page key stays.
 */
export function storablePage(page: StoredPage): StoredPage {
  if (page.finalUrl === undefined) return page
  const finalUrl = pageAddress(page.finalUrl)?.href
  if (finalUrl) return { ...page, finalUrl }
  const { finalUrl: _unsafe, ...rest } = page
  return rest
}

export async function loadPages(): Promise<StoredPage[]> {
  return (await database()).pages.toArray()
}

export async function savePages(pages: StoredPage[]) {
  await (await database()).pages.bulkPut(pages)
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

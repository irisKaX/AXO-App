import type { AxoDatabase, StoredPage } from './database'
import { safeIndexAddress, storablePage, checkSitemapAddresses } from './identity'

/**
 * One-time copy of the AXO 0.1 search index (IndexedDB `axo-site-search`) into the shared database.
 *
 * Safety rules:
 * - The old database is only read. It is never changed or deleted, so AXO 0.1 keeps working and
 *   the copy can be repeated after a rollback.
 * - A page already present in the new database is newer than the old copy and is kept.
 * - Everything is written in one transaction together with the completion marker. If anything
 *   fails, nothing is written and the migration runs again on the next start.
 * - After writing, every eligible old URL is read back; a missing one aborts the transaction.
 * - Without an old database nothing is marked, so data that AXO 0.1 stores later is still copied.
 *
 * Scope: this is the import for the time both versions run side by side. Changes AXO 0.1 makes
 * after the copy are not carried over. The final switch from 0.1 (stop its writes, final export
 * including the sitemap state, conflict and deletion handling, verified rollback, and the transfer
 * from the Pages origin to the extension origin) is a condition of #6, not a repetition of this copy.
 */

export const legacySearchDatabase = 'axo-site-search'
export const legacySearchMarker = 'migration.axo-site-search'
export const searchStateKey = 'search.state'

export type LegacyMigration = { at: number; found: number; added: number; kept: number; source: string | null }

type LegacyData = { pages: StoredPage[]; state?: unknown; omitted: number }

export function readLegacy(finalExport = false): Promise<LegacyData | undefined> {
  return new Promise((resolve, reject) => {
    let missing = false
    // Opening without a version never upgrades an existing database.
    const request = indexedDB.open(legacySearchDatabase)
    request.onupgradeneeded = () => {
      // The database did not exist. Abort, so that reading does not create an empty one.
      missing = true
      request.transaction?.abort()
    }
    request.onerror = () => missing ? resolve(undefined) : reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const close = () => db.close()
      if (finalExport && (db.version !== 1 || [...db.objectStoreNames].join(',') !== 'pages,state')) {
        close()
        reject(new Error('Neznámé schéma starého indexu. Přenos byl zastaven.'))
        return
      }
      if (!db.objectStoreNames.contains('pages')) {
        close()
        resolve(undefined)
        return
      }
      const hasState = db.objectStoreNames.contains('state')
      const transaction = db.transaction(hasState ? ['pages', 'state'] : ['pages'], 'readonly')
      const pages = transaction.objectStore('pages').getAll()
      const state = hasState ? transaction.objectStore('state').get('state') : undefined
      const stateKeys = finalExport ? transaction.objectStore('state').getAllKeys() : undefined
      transaction.oncomplete = () => {
        close()
        const records = (pages.result as unknown[]).filter((page): page is StoredPage =>
          typeof page === 'object' && page !== null && typeof (page as StoredPage).url === 'string')
        if (stateKeys?.result.some(key => key !== 'state')) reject(new Error('Neznámý záznam stavu starého indexu.'))
        else if (finalExport && records.length !== pages.result.length) reject(new Error('Starý index obsahuje neplatný záznam.'))
        else {
          // A legacy store cannot vouch for a protection version.
          for (const record of records) delete record.protection
          const allowed = records.filter(record => safeIndexAddress(record.url))
          resolve({ pages: allowed, state: state?.result, omitted: records.length - allowed.length })
        }
      }
      transaction.onerror = transaction.onabort = () => {
        close()
        reject(transaction.error)
      }
    }
  })
}

export async function migrateLegacySearch(db: AxoDatabase): Promise<LegacyMigration> {
  const done = await db.meta.get(legacySearchMarker)
  if (done) return done.value as LegacyMigration
  const legacy = await readLegacy()
  if (!legacy) return { at: Date.now(), found: 0, added: 0, kept: 0, source: null }

  return db.transaction('rw', db.pages, db.meta, async () => {
    // Another tab may have finished the migration in the meantime.
    const finished = await db.meta.get(legacySearchMarker)
    if (finished) return finished.value as LegacyMigration

    const pages = legacy.pages
    const urls = pages.map(({ url }) => url)
    const existing = await db.pages.bulkGet(urls)
    const missing = pages.filter((_, index) => !existing[index])
    // The copy keeps no redirect token; the AXO 0.1 database itself stays unchanged for rollback.
    await db.pages.bulkAdd(missing.map(storablePage))
    if ((await db.pages.bulkGet(urls)).some((page) => !page)) {
      throw new Error('Migrace lokálního indexu neověřila všechna URL.')
    }
    if (legacy.state && typeof legacy.state === 'object' && !(await db.meta.get(searchStateKey))) {
      checkSitemapAddresses(legacy.state)
      await db.meta.add({ key: searchStateKey, value: legacy.state })
    }
    const result: LegacyMigration = {
      at: Date.now(),
      found: pages.length,
      added: missing.length,
      kept: pages.length - missing.length,
      source: legacySearchDatabase,
    }
    await db.meta.put({ key: legacySearchMarker, value: result })
    return result
  })
}

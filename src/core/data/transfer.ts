import { AxoDatabase, type StoredPage, type MetaRecord, type AssetRecord, type CaptureRecord, type CollectionRecord, type OccurrenceRecord } from './database'
import { legacySearchMarker, readLegacy, searchStateKey } from './legacyMigration'
import { storablePage, storableCollection, storableOccurrence, safeIndexAddress, checkSitemapAddresses, pageAddress, storableAddress, unsafeIndexMessage } from './identity'

const keys = ['axo.startup', 'axo.dashboard.layout.v1', 'axo.dashboard.layout.v2', 'axo.dashboard.layout.v3', 'axo.color-picker.history'] as const
const pending = 'transfer.pending-preferences'
type Preferences = Partial<Record<typeof keys[number], string>>
type Tables = { pages: StoredPage[]; assets: AssetRecord[]; captures: CaptureRecord[]; occurrences: OccurrenceRecord[]; meta: MetaRecord[]; collections: CollectionRecord[] }
type Snapshot = { tables: Tables; preferences: Preferences }
type Difference = { key: string; legacy?: unknown; core?: unknown; sitemap?: boolean }
export type Plan = { snapshot: Snapshot; differences: Difference[]; omitted: number }
// Only v3 producers know the row-level protection marker. v1 lacks collections.
const format = 'axo-transfer-3'
const names = ['assets', 'captures', 'collections', 'meta', 'occurrences', 'pages'] as const
const namesV1 = names.filter(name => name !== 'collections')

function preferences(): Preferences {
  return Object.fromEntries(keys.flatMap(key => {
    const value = localStorage.getItem(key)
    return value === null ? [] : [[key, value]]
  }))
}

async function rows(db: AxoDatabase, exportPlan?: { omitted: number }): Promise<Tables> {
  const [pages, assets, captures, occurrences, meta, collections] = await Promise.all([
    db.pages.toArray(), db.assets.toArray(), db.captures.toArray(), db.occurrences.toArray(), db.meta.toArray(), db.collections.toArray(),
  ])
  // A local export can omit unsafe keys with a count. Keep strict validation
  // on import, including checks of the destination before a retry.
  const allowed = exportPlan ? pages.filter(page => safeIndexAddress(page.url)) : pages
  if (exportPlan) exportPlan.omitted += pages.length - allowed.length
  return protectedTables({ pages: allowed, assets, captures, occurrences, meta, collections })
}

// Apply the same projection to preview, export, import and read-back.
// A checksum detects corruption, not provenance. Never promote v1/v2 text.
function protectedTables(tables: Tables, legacy = false): Tables {
  const { pages, assets, captures, occurrences, meta, collections } = tables
  for (const row of meta) if (row.key === searchStateKey) checkSitemapAddresses(row.value)
  for (const row of [...captures, ...occurrences]) {
    if (pageAddress(row.pageUrl)?.href !== row.pageUrl) throw new Error(unsafeIndexMessage)
  }
  for (const row of collections) {
    if (pageAddress(row.url)?.href !== row.url) throw new Error(unsafeIndexMessage)
    if (legacy && row.data) delete row.data.protection
  }
  if (legacy) {
    for (const row of pages) delete row.protection
    for (const row of occurrences) delete row.protection
  }
  for (const asset of assets) {
    if (asset.url) {
      if (!pageAddress(asset.url)) throw new Error(unsafeIndexMessage)
      asset.url = storableAddress(new URL(asset.url)).href
    }
  }
  return { pages: pages.map(storablePage), assets, captures, occurrences: occurrences.map(storableOccurrence),
    meta, collections: collections.map(storableCollection) }
}

const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Run on a stopped profile's working copy. Opening the core may upgrade its schema, but must
 * never run the one-time copy here: it would hide deletions on the core side before comparison. */
export async function planTransfer(): Promise<Plan> {
  const db = new AxoDatabase()
  try {
    await db.open()
    const skipped = { omitted: 0 }
    const tables = await db.transaction('r', db.tables, () => rows(db, skipped))
    const snapshot = { tables, preferences: preferences() }
    const differences: Difference[] = []
    const legacy = await readLegacy(true)
    if (legacy) {
      checkSitemapAddresses(legacy.state)
      // Compared and shown without tokens: the preview never displays one, and a copy differing only by it is equal.
      const core = new Map(tables.pages.map(page => [page.url, storablePage(page)]))
      const old = new Map(legacy.pages.map(page => [page.url, storablePage(page)]))
      for (const key of new Set([...old.keys(), ...core.keys()])) {
        if (!equal(old.get(key), core.get(key))) differences.push({ key, legacy: old.get(key), core: core.get(key) })
      }
      const state = tables.meta.find(row => row.key === searchStateKey)?.value
      if (!equal(legacy.state, state)) differences.push({ key: searchStateKey, legacy: legacy.state, core: state, sitemap: true })
    } else if (tables.meta.some(row => row.key === legacySearchMarker)) {
      throw new Error('Dříve zkopírovaný starý index chybí. Před exportem ověřte zdrojový profil.')
    }
    return { snapshot, differences, omitted: skipped.omitted + (legacy?.omitted ?? 0) }
  } finally { db.close() }
}

export type Choice = 'legacy' | 'core'
export async function archive(plan: Plan, choices: Choice[]) {
  if (!equal(plan, await planTransfer())) throw new Error('Zdroj se od porovnání změnil. Zavřete ostatní karty a porovnejte indexy znovu.')
  const { tables, preferences } = plan.snapshot
  const pages = new Map(tables.pages.map(row => [row.url, row]))
  const meta = new Map(tables.meta.map(row => [row.key, row]))
  for (const [i, diff] of plan.differences.entries()) {
    const choice = choices[i]
    if (choice !== 'legacy' && choice !== 'core') throw new Error('Vyberte řešení všech rozdílů.')
    const selected = diff[choice]
    if (diff.sitemap) {
      if (selected === undefined) meta.delete(searchStateKey)
      else meta.set(searchStateKey, { key: searchStateKey, value: selected })
    } else if (selected === undefined) pages.delete(diff.key)
    else pages.set(diff.key, selected as StoredPage)
  }
  // Match IndexedDB string key order for exact read-back, including rows added from the old index.
  const sorted = <T>(map: Map<string, T>) => [...map.keys()].sort().map(key => map.get(key)!)
  // Rows stored by earlier versions may hold a token in `finalUrl`; the export never carries it.
  const data = JSON.stringify({ tables: { ...tables, pages: sorted(pages).map(storablePage), meta: sorted(meta) }, preferences })
  return JSON.stringify({ format, sha256: await digest(data), data })
}

async function digest(data: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data))
  return Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2, '0')).join('')
}

function checkPreferences(value: Preferences) {
  if (!value || Array.isArray(value) || typeof value !== 'object' ||
      Object.entries(value).some(([k, v]) => !keys.some(key => key === k) || typeof v !== 'string')) {
    throw new Error('Neplatné předvolby AXO.')
  }
}

/** The DB commit also journals preferences. A closed tab or quota error can retry on next startup. */
export async function finishPreferences(db: AxoDatabase) {
  await db.transaction('rw', db.meta, async () => {
    const record = await db.meta.get(pending)
    if (!record) return
    const prefs = record.value as Preferences
    checkPreferences(prefs)
    for (const key of keys) {
      const value = prefs[key]
      if (value !== undefined) localStorage.setItem(key, value)
    }
    if (!keys.every(key => (prefs[key] ?? null) === localStorage.getItem(key))) throw new Error('Předvolby se nepodařilo ověřit.')
    await db.meta.delete(pending)
  })
}

function parseArchive(source: string) {
  try { return JSON.parse(source) } catch { throw new Error('Soubor AXO je neúplný nebo poškozený.') }
}

export async function importArchive(file: string) {
  if (location.protocol !== 'chrome-extension:') throw new Error('Import vyžaduje nativní AXO.')
  const envelope = parseArchive(file)
  const v1 = envelope?.format === 'axo-transfer-1'
  if ((!v1 && envelope?.format !== 'axo-transfer-2' && envelope?.format !== format) || typeof envelope.data !== 'string' || await digest(envelope.data) !== envelope.sha256)
    throw new Error('Soubor AXO je neúplný nebo poškozený.')
  const { tables, preferences: prefs }: Snapshot = parseArchive(envelope.data)
  checkPreferences(prefs)
  if (!tables || typeof tables !== 'object' || !equal(Object.keys(tables).sort(), v1 ? namesV1 : names)) throw new Error('Neplatné tabulky AXO.')
  if (v1) tables.collections = []
  if (names.some(name => !Array.isArray(tables[name])) ||
      tables.meta.some(row => row.key === pending)) throw new Error('Neplatné tabulky AXO.')
  Object.assign(tables, protectedTables(tables, envelope.format !== format))
  const db = new AxoDatabase()
  try {
    if (await readLegacy(true)) throw new Error('Cíl obsahuje starý index. Použijte čistý profil.')
    await db.open()
    await db.transaction('rw', db.tables, async () => {
      const current = await rows(db)
      const before = preferences()
      if (keys.some(key => before[key] !== undefined && before[key] !== prefs[key])) throw new Error('Cíl obsahuje jiné předvolby. Použijte čistý profil.')
      const journal = current.meta.find(row => row.key === pending)
      if (journal && !equal(journal.value, prefs)) throw new Error('Dokončete předchozí přenos ze stejného souboru.')
      current.meta = current.meta.filter(row => row.key !== pending)
      if (names.some(name => current[name].length > 0) || journal) {
        if (!names.every(name => equal(current[name], tables[name]))) throw new Error('Cíl obsahuje jiná data. Použijte čistý profil.')
      } else {
        for (const name of names) await db.table(name).bulkAdd(tables[name])
      }
      const actual = await rows(db)
      actual.meta = actual.meta.filter(row => row.key !== pending)
      if (!names.every(name => equal(actual[name], tables[name]))) throw new Error('Obsah cíle se liší od exportu.')
      await db.meta.put({ key: pending, value: prefs })
    })
    await finishPreferences(db)
    return names.map(name => name + ' ' + tables[name].length).join(', ')
  } finally { db.close() }
}

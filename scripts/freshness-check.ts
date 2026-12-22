// P0.3 (#150): freshness, history and identity of collected results. Bundled by check-bridge.mjs and run in Chrome
// against the real Collector, Hledání index, search, CSV and transfer code with a real IndexedDB. Synthetic data only.
import { collectRendered, collectServed, readPage, recordFailure, isCurrent } from '../src/core/collector/collector'
import { channelOf, eligible, indexCounts, pageFreshness, recordFreshness, variantOf, attemptText } from '../src/core/collector/freshness'
import { database } from '../src/core/data/database'
import { storableCollection } from '../src/core/data/identity'
import { clearPages, loadPages, savePages } from '../src/core/data/pages'
import { archive, planTransfer } from '../src/core/data/transfer'
import { resultsCsv, search, type SearchOptions } from '../src/tools/search/siteSearch'
import { indexedText } from '../src/modules/preflight/rules'

const base = 'https://www.o2.cz/p03-freshness'
const p2 = base + '?page=2', p3 = base + '?page=3'
const html = (title: string, text: string, links = 1) => ({ page: { finalUrl: base, status: 200, contentType: 'text/html',
  body: `<title>${title}</title><main><h2>${text}</h2><p>${text} obsah</p>` +
    Array.from({ length: links }, (_, i) => `<a href="/l${i}">${i === 250 ? 'l'.repeat(257) : 'l'}</a>`).join('') + '</main>' } })
const failed = (error = 'HTTP 503') => ({ error, status: 'error' as const, httpStatus: 503 })
const options = (query: string): SearchOptions => ({ query, wholeWord: false, caseSensitive: false, diacritics: false, urlPart: 'p03-', scopes: ['text'] })
const served = async (url: string) => (await readPage(url))?.collections.find(r => r.method === 'served-html' && r.channel === channelOf(url))
const row = async (url: string) => (await loadPages()).find(p => p.url === url)!
const brief = (p: Awaited<ReturnType<typeof row>>) => [p.title, p.fetchedAt, pageFreshness(p), p.completeness, p.attempt?.outcome, p.attempt?.at]

async function reset() {
  await clearPages()
  const db = await database()
  await db.collections.filter(r => r.url.includes('p03-')).delete()
}

/** T1, T3, T4, T5, T11, T12, T13: per-variant identity and the index after failures and blocks. */
export async function variants() {
  await reset()
  const out: Record<string, unknown> = {}
  await collectServed(p2, 'custom', html('Strana 2', 'Alfa'), 100)
  await collectServed(p3, 'custom', html('Strana 3', 'Beta'), 200)
  await collectServed(p2, 'custom', failed(), 300)
  out.t1 = { p2: brief(await row(p2)), p3: brief(await row(p3)),
    channels: [(await served(p2))?.channel, (await served(p3))?.channel], current: [isCurrent((await served(p2))!), isCurrent((await served(p3))!)] }
  const report = search(await loadPages(), options('obsah'))
  out.t1search = [report.searched, report.matchedPages, report.stale, report.partial]
  out.t1csv = resultsCsv(report, options('obsah')).split('\r\n')
  // T3: page 3 updates on its own, page 2 does not block it.
  await collectServed(p3, 'custom', html('Strana 3 nová', 'Gama', 251), 400)
  out.t3 = { p3: brief(await row(p3)), found: search(await loadPages(), options('gama')).matchedPages,
    old: search(await loadPages(), options('beta')).matchedPages, p2: brief(await row(p2)) }
  // T4: never read successfully.
  const missing = base + '-missing'
  await collectServed(missing, 'custom', failed('HTTP 404'), 500)
  out.t4 = { row: brief(await row(missing)), status: (await row(missing)).status, record: recordFreshness(await served(missing)) }
  // T5: robots.txt on page 2 and lost access on page 3 mark only that URL; a never-read URL stays untouched.
  await savePages([{ url: base + '-never', status: 'pending', origin: 'custom' }])
  await recordFailure(p2, 'served-html', 'Zakázáno v robots.txt.', 600)
  await recordFailure(p3, 'served-html', 'AXO nemá přístup k webu www.o2.cz.', 600)
  await recordFailure(base + '-never', 'served-html', 'AXO nemá přístup k webu www.o2.cz.', 600)
  const pages = await loadPages()
  out.t5 = { p2: [pageFreshness(await row(p2)), (await row(p2)).attempt?.reason], p3: [pageFreshness(await row(p3)), (await row(p3)).attempt?.reason],
    never: [pageFreshness(await row(base + '-never')), (await row(base + '-never')).attempt], neverRecord: await served(base + '-never') ?? null }
  // T11: D2 counts; the blocked page is offered by no action.
  out.t11 = Object.fromEntries((['pending', 'stale', 'failed', 'all'] as const).map(a => [a, pages.filter(p => eligible(p, a)).map(p => p.url.replace(base, ''))]))
  out.t11counts = indexCounts(pages)
  // T12: age is shown apart from the attempt; nothing expires by time.
  await collectServed(base + '-old', 'custom', html('Stará', 'Delta'), 1)
  out.t12 = [pageFreshness(await row(base + '-old')), attemptText({ at: 600, outcome: 'failed', reason: 'access' }).startsWith('Poslední pokus ')]
  // Preflight reads the index text of the exact variant only.
  const record = (await served(p3))!.data
  out.preflight = [!!indexedText(record, await row(p3)), indexedText(record, await row(p2)) === undefined]
  return out
}

/** T2 (D1): the newest successful read is current also when partial; the last complete one stays as history. */
export async function newestWins() {
  await reset()
  await collectServed(base, 'custom', html('Úplný', 'Starý'), 100)
  await collectServed(base, 'custom', html('Částečný', 'Nový', 251), 200)
  const record = (await served(base))!
  const r = await row(base)
  const now = await loadPages()
  const found = (q: string) => search(now, options(q)).matchedPages
  const out = { row: brief(r), data: [record.data?.title, record.data?.reliability, record.data?.collectedAt],
    last: [record.lastComplete?.title, record.lastComplete?.reliability, record.lastComplete?.collectedAt],
    current: isCurrent(record), found: [found('nový'), found('starý')], mixed: JSON.stringify(record.data).includes('Starý') }
  // A failed refresh keeps the newest usable data, marked older; a newer complete read drops the history copy.
  await collectServed(base, 'custom', failed(), 300)
  const afterFail = [brief(await row(base)), recordFreshness(await served(base)), (await served(base))?.lastComplete?.collectedAt]
  await collectServed(base, 'custom', html('Další', 'Další'), 400)
  const afterComplete = [brief(await row(base)), (await served(base))?.lastComplete ?? null]
  return { ...out, afterFail, afterComplete }
}

/** T7: every delivery order of reads and failures gives the same record and index row. */
export async function orders() {
  const steps: [number, ReturnType<typeof html> | ReturnType<typeof failed>][] = [
    [100, html('A', 'A')], [200, html('B', 'B', 251)], [300, failed()], [150, html('C', 'C')]]
  const permutations = <T,>(list: T[]): T[][] => list.length < 2 ? [list] : list.flatMap((item, i) =>
    permutations([...list.slice(0, i), ...list.slice(i + 1)]).map(rest => [item, ...rest]))
  const results = new Set<string>()
  for (const order of permutations(steps)) {
    await reset()
    for (const [at, outcome] of order) await collectServed(base, 'custom', outcome, at)
    const r = await row(base), record = (await served(base))!
    results.add(JSON.stringify([brief(r), record.data?.collectedAt, record.lastComplete?.collectedAt, record.attempt.at, record.attempt.outcome]))
  }
  return [...results]
}

/** T8: concurrent writers and a stale URL list do not lose a collected row. */
export async function concurrency() {
  await reset()
  await savePages([{ url: p2, status: 'pending', origin: 'sitemap' }, { url: p3, status: 'pending', origin: 'sitemap' }])
  await Promise.all([collectServed(p2, 'sitemap', html('Dvě', 'Dvě'), 100), collectServed(p3, 'sitemap', html('Tři', 'Tři'), 100),
    collectServed(p2, 'sitemap', html('Dvě nová', 'Dvě'), 200)])
  // Another tab adds the same URLs from its outdated list.
  await savePages([{ url: p2, status: 'pending', origin: 'custom' }, { url: base + '-added', status: 'pending', origin: 'custom' }])
  return { p2: brief(await row(p2)), p3: brief(await row(p3)), added: (await row(base + '-added')).status,
    channels: (await readPage(base))?.collections.filter(r => r.method === 'served-html').map(r => r.channel).sort() }
}

/** T13 (D4): unknown variants keep no history and confirm nothing; pagination is the only known variant. */
export async function unknown() {
  const page = 'https://www.o2.cz/p03-rendered'
  const capture = (title: string, extra: object) => ({ protection: 1, url: page, title, metaTitle: '', description: 'D', canonical: '',
    robots: [], headings: [{ level: 1, text: title }], links: [], openGraph: [], structured: [], structuredMarkup: [], truncated: false, images: [], ...extra })
  await collectRendered(capture('Prostá', { hasQuery: false }) as never, 100)
  await collectRendered(capture('Neznámá A', { hasQuery: true }) as never, 200)
  await collectRendered(capture('Neznámá B', { hasQuery: true }) as never, 300)
  await collectRendered(capture('Stránka 2', { hasQuery: true, pageVariant: '?page=2' }) as never, 400)
  await collectRendered(capture('Podvržená', { hasQuery: true, pageVariant: '?page=2&x=1' }) as never, 500)
  // A failure of a tab with an unknown variant cannot be attributed.
  await recordFailure(page, 'rendered-dom', 'Stránka se změnila.', 600, 'variant')
  const records = (await readPage(page))!.collections.filter(r => r.method === 'rendered-dom')
  const by = Object.fromEntries(records.map(r => [r.channel, [r.data?.title, r.attempt.outcome, r.attempt.at, r.lastComplete?.title ?? null]]))
  return { by, ids: [variantOf('https://www.o2.cz/a?page=2'), variantOf('https://www.o2.cz/a?utm_source=x') ?? null,
    variantOf('https://www.o2.cz/a?page=2&utm_source=x') ?? null, variantOf('https://www.o2.cz/a?page=2#x') ?? null,
    variantOf('https://www.o2.cz/a?page=02') ?? null, channelOf('https://www.o2.cz/a?page=2'), channelOf('https://www.o2.cz/a?gclid=1'), channelOf('https://www.o2.cz/a')] }
}

/** T9 + T10: the stored state survives a restart (read by the check after reload) and transfer keeps P0.3 fields. */
export async function transfer() {
  await collectServed(base, 'custom', html('Částečný 2', 'Částečný', 251), 500)
  const record = (await served(base))!
  const plan = await planTransfer()
  const exported = JSON.parse(JSON.parse(await archive(plan, plan.differences.map(() => 'core'))).data).tables
  const page = exported.pages.find((p: { url: string }) => p.url === base)
  const evidence = exported.collections.find((r: { url: string; method: string }) => r.url === base && r.method === 'served-html')
  const legacy = storableCollection({ ...record, lastComplete: { ...record.data!, protection: undefined } })
  const kept = storableCollection({ ...record, lastComplete: record.data })
  return { exported: [page?.attempt?.outcome, page?.completeness, evidence?.attempt?.at, evidence?.lastComplete?.collectedAt ?? null],
    legacyHistory: legacy.lastComplete ?? null, keptHistory: kept.lastComplete?.collectedAt,
    attempt: kept.attempt.at }
}

export { reset, loadPages }

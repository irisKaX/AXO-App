// Synthetic data only. Run in the disposable Chrome profile of check-bridge.mjs.
import { collectMetadata } from '../extension/collect.js'
import { collectRendered, collectServed, readPage } from '../src/core/collector/collector'
import { htmlEvidence } from '../src/core/collector/htmlEvidence'
import { database } from '../src/core/data/database'
import { schema } from '../src/modules/preflight/schema'
import { priceRows } from '../src/modules/preflight/prices'
import { loadPages } from '../src/core/data/pages'
import { archive, planTransfer } from '../src/core/data/transfer'
import { resultsCsv, scopeLabels, search, type SearchOptions } from '../src/tools/search/siteSearch'

const url = 'https://www.o2.cz/privacy-fixture?page=2'
const oldUrl = 'https://www.o2.cz/privacy-legacy'
const prose = 'Proč O₂? (nebo ne?) Opravdu?! Volejte (zdarma?) 800 02 02 02 Ceny?Ne Kód a#b'
const markup = `<title>PublicSEO</title><meta name="description" content="PublicDescription">
  <script type="application/ld+json">${JSON.stringify({
    '@type': 'Product', name: 'PublicProduct #1', description: '<b>PublicInfo</b><form>ProbeDescription</form> (https://u:ProbeEmbedded@www.o2.cz/path?token=ProbeURL)',
    '@id': '#tariff-a404479', seller: { '@id': 'https://www.o2.cz/#organization' },
    image: 'https://www.o2.cz/osobni/-a377167?field=data&_linka=a1388137&token=ProbeImage',
    potentialAction: { target: 'https://www.o2.cz/vyhledavani?query={search_term_string}&session=ProbeAction' },
    brand: { '@id': '#token=ProbeBrand' }, manufacturer: { '@id': '#token=ProbeBrand', name: 'PublicBrand' },
    offers: [{ '@id': '#session=ProbeOffer', '@type': 'Offer', price: 349, priceCurrency: 'CZK',
      nested: [{ token: 'ProbeToken', api_key: 'ProbeKey', session: { id: 'ProbeSession' } }],
      url: 'https://user:ProbeUser@www.o2.cz/public?page=3&opaque=ProbeQuery#ProbeHash',
      image: ['/image.jpg?signature=ProbeRelative', '//cdn.test/photo?token=ProbeRemote',
        'https://www.o2.cz/path?q=ProbeSearch&query=ProbeFilled&field=ProbeField&_linka=ProbeLink'] }],
  })}</script>
  <script type="application/ld+json">{"broken":ProbeInvalid}</script>
  <header>PublicMenu<select><option>ProbeMenu</option></select></header>
  <form><h2>ProbeForm</h2><button>ProbeButton</button><input value="ProbeInput">
    <meta name="description" content="ProbeMeta"><script type="application/ld+json">{"name":"ProbeScript"}</script></form>
  <p>PublicArticle<textarea>ProbeTextarea</textarea> PublicEnd</p>
  <h2>PublicHeading <span contenteditable="true">ProbeChild</span></h2>
  <p>PublicSection ${prose} https://www.o2.cz/path?token=ProbeText</p><output>ProbeOutput</output>
  <section contenteditable><span contenteditable="false">ProbeEditable</span>
    <img src="/-a1234" alt="ProbeAlt"><span itemprop="name" content="ProbeMicro"></span>
  </section><img alt="PublicAlt" src="/-a5678"><a href="/abc">PublicLink<span contenteditable>ProbeAnchor</span></a>
  <h3>${prose}</h3><img alt="${prose}" src="/-a5555"><a href="/prose">${prose}</a>
  <a href="/abc?token=ProbeUrl">https://www.o2.cz/abc?token=ProbeLabel</a>`

const options: SearchOptions = { query: 'Public', scopes: Object.keys(scopeLabels) as SearchOptions['scopes'],
  caseSensitive: false, wholeWord: false, diacritics: true, urlPart: 'privacy-fixture' }

// The card title deliberately differs. Only the collected @id can establish the link.
export function pairing(structured: string[]) {
  const card = { title: 'Card', subtitle: '', id: 'tariff-a404479', visible: true, features: [], lines: [], priceNotes: [],
    prices: [{ current: '349 Kč', old: '', label: 'Akční cena měsíčně · samostatně', visible: true }] }
  return priceRows([card], schema(structured), true)[0]?.proof ?? ''
}

export async function inspect() {
  const page = await collectServed(url, 'custom', { page: { body: markup, finalUrl: url, status: 200, contentType: 'text/html' } })
  const plan = await planTransfer()
  const file = await archive(plan, [])
  const report = search([page], options)
  const privateReport = search([page], { ...options, query: 'Probe' })
  return { page, plan, file, report, privateReport, csv: resultsCsv(report, options),
    privateRows: resultsCsv(privateReport, options).split('\r\n').slice(2), history: await readPage(url) }
}

export async function rendered() {
  // The host is an intercepted test page. No content from an actual site is read.
  const source = new DOMParser().parseFromString(markup, 'text/html')
  document.head.replaceChildren(...source.head.childNodes)
  document.body.replaceChildren(...source.body.childNodes)
  await Promise.allSettled(Array.from(document.images, image => image.decode()))
  const data = await collectMetadata(location.href, new WeakMap())
  if (!data) throw new Error('Missing capture')
  return { data, evidence: [...document.querySelectorAll('h2, form, section, p')].map(node => htmlEvidence(node)) }
}

export async function storeRendered(data: NonNullable<Awaited<ReturnType<typeof collectMetadata>>>) {
  await collectRendered(data, Date.now())
  return readPage(data.url)
}

export async function afterRestart() {
  const pages = await loadPages()
  return { report: search(pages, options), history: await readPage(oldUrl), file: await archive(await planTransfer(), []) }
}

// A previously complete record must not block a safe partial rebuild. Seed
// without the application projection, as an older build would have written it.
export async function legacy() {
  const db = await database()
  const address = oldUrl
  const original = { url: address, origin: 'custom' as const, status: 'ok' as const, fetchedAt: 1,
    title: 'ProbeTitle', sections: [{ heading: 'ProbeLegacy', text: 'Public ProbeText' }], structured: ['Product\0ProbeToken'] }
  const key = { url: address, method: 'served-html' as const, channel: 'page' as const }
  await db.pages.put(original)
  await db.collections.put({ ...key, attempt: { at: 1, outcome: 'complete', error: 'ProbeError' },
    data: { ...key, reliability: 'complete', collectedAt: 1, scope: ['alts'], alts: ['ProbeAlt'],
      canonical: address + '?page=4&token=ProbeCanonical', title: 'ProbeLegacy', metaTitle: '', description: '', headings: [], structured: [], links: [], robots: [], openGraph: [] } })
  await db.occurrences.put({ pageUrl: address, channel: 'page', assetId: 'legacy', ordinal: 1, position: 0,
    domain: 'www.o2.cz', kind: 'image', alt: 'ProbeOldAlt', seenAt: 1, source: 'dom' })
  const before = await readPage(address)
  const plan = await planTransfer()
  const file = await archive(plan, [])
  const page = await db.pages.get(address)
  const report = search([original], { ...options, urlPart: '' })
  const failed = await collectServed(address, 'custom', { error: 'ProbeFailure', status: 'error' }, 2)
  const body = '<p>Rebuilt</p><form>ProbeRebuilt</form>' +
    '<script type="application/ld+json">' + 'ProbeLarge'.repeat(21000) + '</script>' +
    '<script type="application/ld+json">{"name":"visible"}</script>'.repeat(19) +
    '<script type="application/ld+json">{"name":"ProbeOverLimit"}</script>'
  const rebuilt = await collectServed(address, 'custom', { page: { body, finalUrl: address, status: 200, contentType: 'text/html' } }, 3)
  const after = await readPage(address)
  return { before, plan, file, page, report, failed, rebuilt, after }
}

export async function mixedKeys() {
  const db = await database()
  const key = 'https://www.o2.cz/osobni/q'
  await db.pages.bulkPut([key, key + '?', key + '?token=ProbeKey', key + '#ProbeHash', 'https://ProbeUser@www.o2.cz/']
    .map(url => ({ url, status: 'ok' as const, origin: 'custom' as const, title: 'ProbeLegacy' })))
  let omitted = 0
  const pages = await loadPages(count => { omitted = count })
  const plan = await planTransfer()
  return { pages, omitted, plan, file: await archive(plan, []), report: search(pages, options) }
}

import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { analysisNotes, collectionState, covered, scopeRows, type Coverage } from '../src/core/collector/coverage'
import { collectRendered, collectServed, readPage } from '../src/core/collector/collector'
import { archive, planTransfer } from '../src/core/data/transfer'
import { imageSummary, webWorkspaceImages } from '../src/core/data/imageWorkspace'
import { database } from '../src/core/data/database'
import { noAccess } from '../src/core/bridge/siteAccess'
import { robotsState } from '../src/core/collector/profile'
import { InspectorOverview } from '../src/modules/inspector/InspectorOverview'
import { linkRows } from '../src/modules/inspector/linkAnalysis'
import { dashboardResult } from '../src/modules/preflight/dashboardResult'
import { periods } from '../src/modules/preflight/periods'
import { Properties } from '../src/modules/preflight/Offers'
import { collectMetadata } from '../extension/collect.js'
import { servedDocument, servedFields } from '../src/core/collector/html'
import { checkPage } from '../src/modules/preflight/rules'

const card = (features: number, prices = 1, notes = 1) =>
  '<section class="d3-tariff"><h2 class="d3-tariff__title">Test</h2>' +
  '<p class="d3-tariff__price-block"><strong>500 Kč</strong></p>'.repeat(prices) +
  '<p class="d3-tariff__price-comparison__legal">Poznámka</p>'.repeat(notes) +
  '<div class="d3-tariff__feature__item">Parametr</div>'.repeat(features) + '</section>'
const bg = '<div style="background-image:url(/image/a)"></div>'
const img = '<img alt="A" src="/empty">'
async function collect(body: string) {
  document.head.innerHTML = '<title>Rozsah</title>'
  document.body.innerHTML = body
  await document.images[0]?.decode().catch(() => {})
  const data = await collectMetadata(location.href, new WeakMap())
  if (!data) throw Error('Fixture navigated')
  return data
}

type Capture = Awaited<ReturnType<typeof collect>>
function expect(value: unknown, message: string): asserts value {
  if (!value) throw Error(message)
}
function exact(c: Coverage | undefined, total: number, limit: number, field: string) {
  expect(c && 'processed' in c && c.total === total && c.processed === Math.min(limit,total), field + ' count ' + total)
  expect(total > limit ? c.state === 'partial' && c.reason === 'limit' && c.limit === limit : c.state === 'complete',
    field + ' limit ' + total)
}
function check(data: Capture, title: string) {
  const findings = checkPage(data,!data.truncated,'Live Web','indexed')
  return findings.find(f => f.title === title)?.status
}
function inspector(data: Capture) {
  const target = document.createElement('div')
  const root = createRoot(target)
  flushSync(() => root.render(createElement(InspectorOverview,{
    access:noAccess, collected:data, headingsComplete:covered(data.diagnostics,'headings'),
    links:linkRows(data), robots:robotsState(data.robots,undefined,covered(data.diagnostics,'robots')),
    timing:periods([],[],data.url,'Live Web',Date.now()), images:{ unit:'URL', thumbnails:[] },
    live:true, types:[], frames:[], busy:false, select:() => {},
  })))
  const attention = target.querySelector('.pi-attention')?.textContent ?? ''
  if (data.offerCards[0]) {
    flushSync(() => root.render(createElement(Properties, { card:data.offerCards[0] })))
    expect(target.textContent.includes('Parametry · 24 z 25'), 'card scope beside its parameters')
  }
  root.unmount()
  return attention
}

async function stored(address: string) {
  const page = await readPage(address)
  expect(page, 'missing evidence for ' + address)
  return page
}

const url = 'https://coverage.test/'
const html = img.repeat(251) + '<a href="/abc">Link</a>'.repeat(280)
export async function run() {
  for (const n of [-1,0,1]) {
    for (const [part,limit,markup] of [
      ['features',24,card(24+n)], ['prices',12,card(1,12+n)], ['priceNotes',6,card(1,1,6+n)],
    ] as const) {
      const data = await collect(markup + card(1))
      const [offer,other] = data.offerCards
      exact(offer.coverage?.[part],limit+n,limit,part)
      expect(offer[part].length === Math.min(limit,limit+n) && !!offer.partial === (n > 0) && !other.partial,part + ' per card')
      expect(data.truncated === (n > 0) && data.diagnostics.offerCardsComplete === (n <= 0),part + ' aggregate')
      if (n > 0) expect(check(data,'Neúplná karta · 1') === 'Neověřeno' && !check(data,'Neúplná karta · 2'), 'card finding')
    }
    for (const area of ['backgrounds','images'] as const) {
      const background = area === 'backgrounds'
      const data = await collect((background ? bg : img).repeat(250+n))
      exact(data.diagnostics.coverage[area],250+n,250,area)
      expect(data.truncated === (n > 0) && data.images.length === Math.min(250,250+n),area + ' output')
      const summary = imageSummary(data.diagnostics,webWorkspaceImages(data))
      expect(summary.noAlt === (n > 0 && !background ? undefined : 0), 'ALT count in Inspector')
      expect(check(data,'Chybějící atribut ALT') === (n > 0 && !background ? 'Neověřeno' : 'V pořádku'), 'independent ALT')
    }
  }
  const conflict = '<script type="application/ld+json">' + JSON.stringify({
    '@type':'Product', name:'Test', offers:{ '@type':'Offer', name:'Běžná cena měsíčně · samostatně', priceCurrency:'CZK', price:599 },
  }) + '</script>' + card(25,1,0).replace('<strong>', '<span class="d3-tariff__price-block__label">Samostatně měsíčně</span><strong>')
  expect(check(await collect(conflict),'Cena · Test') === 'Chyba', 'a parameter limit must not hide a proven price difference')
  const unrelated = card(1,13).replace('Test','Other')
  expect(check(await collect(conflict + unrelated),'Cena · Test') === 'Chyba','another card must not suppress a price difference')
  const exactScan = await collect('<div></div>'.repeat(11997) + bg)
  exact(exactScan.diagnostics.coverage.elements,12000,12000,'elements')
  exact(exactScan.diagnostics.coverage.backgrounds,1,250,'last in-scope background')
  const last = await collect('<div></div>'.repeat(11998) + bg)
  const { elements, backgrounds } = last.diagnostics.coverage
  exact(elements,12001,12000,'elements')
  expect(last.truncated && backgrounds?.state === 'partial' && backgrounds.reason === 'scan' &&
    backgrounds.total === undefined && backgrounds.atLeast === 0 && backgrounds.processed === 0,'unknown CSS count')
  expect(scopeRows(last.diagnostics).some(r => r.area === 'backgrounds' && r.text.includes('další nelze vyloučit')), 'no false zero')
  const both = await collect(bg.repeat(251) + '<div></div>'.repeat(11748))
  const lower = both.diagnostics.coverage.backgrounds
  expect(lower?.state === 'partial' && lower.atLeast === 251 && lower.limit === 250 && !('total' in lower), 'two CSS limits')
  const mixed = await collect(html + card(25))
  const clipped = await collect('<button>' + 'x'.repeat(257) + '</button>' + '<h2>A</h2>'.repeat(251))
  expect(clipped.diagnostics.coverage.controls?.state === 'partial' && check(clipped,'H1') === 'Neověřeno' &&
    check(clipped,'Description') === 'Varování','independent control, heading and metadata scope')
  exact(mixed.diagnostics.coverage.links,280,Infinity,'DOM links')
  expect(mixed.links.length === 280 && check(mixed,'Description') === 'Varování' && check(mixed,'Neplatné cíle') === 'V pořádku', 'independent checks')
  expect(inspector(mixed).includes('Chybí popis') && analysisNotes(mixed).includes('Chybí popis'), 'Inspector and history')
  const findings = checkPage(mixed,false,'Live Web','indexed')
  const context = { url, at:1, source:'snapshot', profile:'Live Web', purpose:'indexed', partial:true, coverage:'Částečná data' } as const
  const result = dashboardResult(findings,context)
  expect(result.top.includes('Description') && result.warnings && result.pending, 'Dashboard retains warning')
  expect(dashboardResult([],context).state === 'Neověřeno','an empty selection proves nothing')
  const unresolved = dashboardResult(findings.filter(f => f.section === 'Images'),context)
  expect(unresolved.state === 'Neověřeno' && !unresolved.title.includes('Bez chyb'), 'no false pass')
  const defect = await collect('<img src="/image/a">' + img.repeat(250) + '<h1></h1>' + '<h2>A</h2>'.repeat(250))
  expect(check(defect,'Chybějící atribut ALT') === 'Varování' && check(defect,'H1') === 'Varování','observed defects win')
  const legacy = structuredClone(mixed)
  Reflect.deleteProperty(legacy.diagnostics,'coverage')
  legacy.diagnostics.incomplete = []
  legacy.truncated = false
  expect(collectionState(legacy) === 'unverified' && check(legacy,'Description') === 'Neověřeno' &&
    !inspector(legacy).includes('Chybí popis'), 'legacy snapshot without scope')
  const served = servedFields(servedDocument(html),url)
  exact(served.diagnostics.coverage.images,251,250,'HTML images')
  exact(served.diagnostics.coverage.links,280,Infinity,'HTML links')
  expect(served.diagnostics.coverage.backgrounds?.state === 'unavailable' && served.links.length === 280, 'HTML lacks computed CSS')
  const empty = await collect('')
  exact(empty.diagnostics.coverage.backgrounds,0,250,'empty CSS')
  expect(empty.diagnostics.coverage.metaEvidence?.state === 'unverified' && check(empty,'Ceny') === 'Nepoužije se','not run vs empty')
  const complete = await collect(bg)
  await collectRendered({...complete,url,hasQuery:false},1)
  for (const [index,data] of [legacy,last].entries()) {
    const saved = await collectRendered({...data,url,hasQuery:false,images:[],truncated:false},index+2)
    expect(saved?.assets.status === 'merged', 'partial or legacy capture cannot replace assets')
  }
  await collectRendered({...mixed,url:url+'mixed',hasQuery:false},4)
  // The request itself cannot be replayed from the saved image list. Retain the proven failure count.
  expect(defect.diagnostics.images.failed === 1,'the fixture contains one broken IMG')
  await collectRendered({...defect,url:url+'defect',hasQuery:false},6)
  await collectServed(url+'mixed','custom',{page:{body:html,contentType:'text/html',finalUrl:url+'mixed',status:200}},5)
  const db = await database()
  expect((await db.captures.get(url))?.replacedAt === 1, 'a limited attempt cannot move the replacement boundary')
  const old = (await stored(url)).collections[0]
  // A record that claims a complete read but carries only legacy diagnostics (P0.3: the complete read is the history copy).
  const claimed = old.lastComplete ?? old.data
  expect(claimed?.reliability === 'complete', 'old record')
  const oldUrl = url+'legacy'
  const { lastComplete: _history, ...plain } = old
  await db.collections.put({...plain, url:oldUrl, data:{...claimed!,url:oldUrl,diagnostics:legacy.diagnostics},attempt:{at:1,outcome:'complete'}})
  const file = await archive(await planTransfer(),[])
  expect(!file.includes('access_token'), 'no protected fields in archive')
  return file
}

export async function reopened() {
  const earlier = await stored(url)
  const { data, attempt, current, lastComplete } = earlier.collections[0]
  // P0.3 (D1): the newest successful read is current also when partial; the complete snapshot stays as history.
  expect(data?.collectedAt === 3 && current && lastComplete?.collectedAt === 1 && lastComplete.reliability === 'complete' &&
    attempt.at === 3 && attempt.coverage?.backgrounds?.state === 'partial', 'newest partial read current, complete snapshot kept as history')
  expect(earlier.occurrences.length === 1 && earlier.occurrences[0].kind === 'background' && earlier.occurrences[0].seenAt === 1,
    'saved background survived partial reads and transfer')
  const { collections } = await stored(url+'mixed')
  expect(collections.length === 2,'both sources reopened')
  for (const record of collections) {
    const d = record.data
    expect(d, 'restored data')
    expect(collectionState(d) === 'partial' && analysisNotes(d).includes('Chybí popis') &&
      checkPage(d,false,'Live Web','indexed').some(f => f.title === 'Description' && f.status === 'Varování'), 'stored mixed verdict')
    exact(d.diagnostics?.coverage?.links,280,Infinity,'stored links')
    if (d.method === 'rendered-dom') exact(d.offerCards?.[0].coverage?.features,25,24,'stored offer')
  }
  const failure = (await stored(url+'defect')).collections[0].data
  expect(failure && checkPage(failure,false,'Live Web','indexed').some(f =>
    f.title === 'Nenačtené obrázky' && f.status === 'Varování' && f.occurrences === 1), 'stored positive image error')
  expect(collectionState((await stored(url+'legacy')).collections[0].data) === 'unverified','old scope stays unknown')
  return true
}

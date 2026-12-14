import { servedFields } from '../src/core/collector/html'
import { filterRows, initial, linkRows } from '../src/modules/inspector/linkAnalysis'
// Checks of the domain adapters with synthetic identifiers, bundled by check-bridge.mjs and run in Chrome.
import { componentIdentity } from '../src/core/domains'
import { currentComponent } from '../src/core/domains/adapter'
import { pageContent } from '../src/core/collector/relevance'
import { storableCollection } from '../src/core/data/identity'
import { layersOf } from '../src/modules/xray/layers'
import { componentsOf, inspectIdentifiers } from '../src/core/domains/inspect'
import { o2 } from '../src/core/domains/o2'
import { characters, guides, isO2, lengthBand, o2Title, textLimit } from '../src/modules/inspector/metadataRules'

import { linkContext } from '../src/core/collector/linkContext'
import { checkLink } from '../src/modules/inspector/linkCheck'
export { inspectIdentifiers }

type Case = [string, unknown, unknown]

function linkDiagnosticsChecks(): Case[] {
  const page = 'https://www.o2.cz/osobni'
  const sample = new DOMParser().parseFromString(`
    <a href=""></a><a href="#missing" id="link-a123"></a><a href="#found"><img alt="Logo"></a>
    <a name="found"></a><a href="#" aria-label="Menu"></a><a href="http://example.test/">Other</a>
    <a href="/osobni/oneplay">Clean</a><a href="/osobni/oneplay?token=private">Variant</a>
    <footer><a href="/osobni/oneplay">Footer</a></footer>`, 'text/html')
  const fields = servedFields(sample, page)
  const rows = linkRows({ ...fields, url: page }, () => ({ state: 'notfound', status: 404, label: 'Nenalezeno' }))
  const rebased = servedFields(new DOMParser().parseFromString(
    '<base href="https://example.test/"><a href="/osobni"><span aria-hidden="true">icon</span></a>', 'text/html'), page)
  return [
    ['served base resolves before eligibility', rebased.links, ['https://example.test/osobni']],
    ['hidden icon is not a name', rebased.linkDetails[0].missingName, true],
    ['empty outside HTTP evidence', fields.diagnostics.emptyLinks, 1],
    ['unnamed missing local fragment', rows[0].issues, ['name','fragment']],
    ['own CMS evidence', rows[0].detail?.cmsId, 'a123'],
    ['named anchor and image alt', rows[1].issues.includes('fragment') || rows[1].issues.includes('name'), false],
    ['placeholder with accessible name', rows[2].issues.includes('empty') && !rows[2].issues.includes('name'), true],
    ['HTTP target', rows[3].issues.includes('http'), true],
    ['no inherited verification on variant', rows[5].issues, []],
    ['unique after location and search', filterRows(rows, { ...initial, unique: true, place: 'footer', query: 'FOOT' }).map(r => r.index), [6]],
    ['confirmed failure', filterRows(rows, { ...initial, issue: 'broken', query: 'oneplay' }).map(r => r.index), [4,6]],
    ['old evidence has no invented diagnosis', linkRows({ url: page, links: [page] }, () => undefined)[0].issues, []],
  ]
}

export function run(): Case[] {
  const rules = o2.componentRules
  const asset = (address: string) => o2.assetIdentity(new URL(address)) ?? null
  const component = (input: Parameters<typeof componentIdentity>[1]) => componentIdentity(rules, input)
  const markup = `
    <div id="m-sample-a100010" class="d3-headline"><div class="d3-btn"></div><div class="d3-btn"></div></div>
    <div class="d3-update" data-d3update-url="/osobni/sample/-a100011.xml?result_mode=page_element"></div>
    <div class="d3-faq"></div><div class="d3-component--hidden"></div>
    <img src="https://www.o2.cz/-a100012?field=data&_linka=a900012"><img src="https://cdn.example.test/icon.svg"><img src="">`
  const sample = new DOMParser().parseFromString(markup, 'text/html')
  // #30: a content module without a type class is a section with a real ID; other `-a<N>` ids are not.
  // Tracking values: own attribute or the only link, never one of several; an ID only for a documented button.
  const sections = new DOMParser().parseFromString(`
    <section id="m-offer-a100020"><div class="d3-tariff"><a class="d3-btn" data-tracking-button-id="a100021">x</a></div>
    <div class="d3-tariff"><a data-tracking-button-id="a100022">x</a><a data-tracking-button-id="a100023">y</a></div>
    <div class="d3-infobox"><p><a data-tracking-button-id="a100025">z</a></p></div></section>
    <div id="o-other-a100024"><div class="d3-text"></div></div>`, 'text/html')
  // Reference evidence (#30), synthetic: page token chain, outer container, tariff card, FAQ item, button.
  const reference = new DOMParser().parseFromString(`<head><meta name="lbxid" content="a100030a100031"></head><body>
    <div class="d3-tariffs__container" id="tariffs-a100032"><div class="d3-tariffs">
      <div class="d3-tariff" id="tariff-a100033"><img src="https://www.o2.cz/-a100032?field=data">
        <div class="d3-btn"><a href="/x/-a100039" data-tracking-button-id="a100034">x</a></div>
        <div class="d3-update" data-d3update-url="/x/-a100035.xml?result_mode=page_element"></div></div></div></div>
    <div class="d3-faq"><div class="d3-faq__question" id="q-a100036"></div><div class="d3-faq__answer" id="x-a100037"></div>
      <div class="d3-faq__item__container"></div></div>
    <a class="d3-btn" data-tracking-button-id="track-1">y</a><div class="d3-infobox" data-tracking-button-id="a100038"></div></body>`, 'text/html')
  const evidence = componentsOf(reference, 'www.o2.cz').map(({ kind, id, type, source, reference: ref }) => [kind, id, type, source, ref ?? ''].join(' '))
  const page = (content: string) => componentsOf(new DOMParser().parseFromString(`<meta name="lbxid" content="${content}">`, 'text/html'), 'www.o2.cz')[0]?.id ?? null
  const rows = componentsOf(sections, 'www.o2.cz').map(({ kind, id, type, tracking, parentIndex }) => ({ kind, id, type, tracking, parentIndex }))
  return [
    ...linkDiagnosticsChecks(),
    ['O2 asset ID with rendition', asset('https://www.o2.cz/osobni/-a100001?field=data2x&_linka=a900001'), { key: 'a100001', source: 'url-path', variant: 'data2x' }],
    ['O2 asset ID without a valid rendition', asset('https://www.o2.cz/-a100001?field=%3Cscript%3E'), { key: 'a100001', source: 'url-path' }],
    ['no ID inside a longer segment', asset('https://www.o2.cz/x-a100001'), null],
    ['no ID beyond 12 digits', asset('https://www.o2.cz/-a1234567890123'), null],
    ['no ID on another host', asset('https://cdn.example.test/-a100001'), null],
    ['component with its own ID', component({ id: 'm-sample-a100010', classes: ['d3-headline'], index: 0 }),
      { kind: 'real', id: 'a100010', type: 'd3-headline', source: 'element-id' }],
    // #30: an update address names content the element loads, so it is a reference and not the element's ID.
    ['page element with an update address', component({ classes: ['d3-update'], updateUrl: '/x/-a100011.xml?result_mode=page_element', index: 0 }),
      { kind: 'unknown', type: 'd3-update', source: 'none', reference: 'a100011' }],
    ['component inside a module', component({ classes: ['d3-btn'], moduleId: 'a100010', index: 1 }),
      { kind: 'derived', id: 'a100010/d3-btn#1', type: 'd3-btn', source: 'module-position' }],
    ['component without any ID', component({ classes: ['d3-faq', 'd3-faq__item'], index: 0 }), { kind: 'unknown', type: 'd3-faq', source: 'none' }],
    ['modifier class is not a type', component({ classes: ['d3-component--hidden'], index: 0 }), { kind: 'unknown', type: undefined, source: 'none' }],
    ['public and private O2 pages', ['https://www.o2.cz/osobni/oneplay', 'https://www.o2.cz/kosik', 'http://www.o2.cz/', 'https://www.o2.cz.example.test/']
      .map((address) => o2.isPublicUrl(new URL(address))), [true, false, false, false]],
    ['identifier counts of a page', inspectIdentifiers(sample, 'www.o2.cz'), {
      adapter: 'o2', images: { real: 1, derived: 1, unknown: 1 }, components: { real: 1, derived: 2, unknown: 2 },
    }],
    ['reference evidence: page, containers, items, buttons; references are not IDs', evidence, [
      'real a100031 page meta-lbxid ',
      'real a100032 d3-tariffs__container element-id ',
      'derived a100032/d3-tariffs#0 d3-tariffs module-position ',
      'real a100033 d3-tariff element-id ',
      'real a100034 d3-btn tracking-id ',
      'derived a100033/d3-update#0 d3-update module-position a100035',
      'unknown  d3-faq none ',
      'real a100036 d3-faq__question element-id ',
      'unknown  d3-btn none ',
      'unknown  d3-infobox none ',
    ]],
    // Review of #39, P3: separators only between tokens.
    ['page ID only from a plain token chain', ['a100040', 'a1 a100041', 'a1a100044', 'x-a100042', 'a100043 <b>', '', 'a1a22/-', '/a1a22', 'a1  a22'].map(page),
      ['a100040', 'a100041', 'a100044', null, null, null, null, null, null]],
    // Review of #39, P2: a button class anywhere in the class list.
    ['button ID whatever the class order', ['d3-text d3-btn', 'd3-btn d3-text'].map((classes) => componentsOf(new DOMParser().parseFromString(
      `<div id="m-x-a100050"><a class="${classes}" data-tracking-button-id="a100051">x</a></div>`, 'text/html'), 'www.o2.cz')[1]).map(({ kind, id, source }) => `${kind} ${id} ${source}`),
      ['real a100051 tracking-id', 'real a100051 tracking-id']],
    // Review of #39, P2: only the last path segment of the parsed update address names loaded content.
    ['update reference from the requested path only', ['/loader?return=/-a100060.xml', '/x/-a100061.xml?result_mode=page_element', '/x/-a100062.xml/next', '/x/-a100063.xml#-a1.xml']
      .map((updateUrl) => component({ classes: ['d3-update'], updateUrl, index: 0 }).reference ?? null), [null, 'a100061', null, 'a100063']],
    // Review of #39, P2: evidence stored before #30 reads its update address as a reference, also on import.
    ['stored update address before #30', [
      currentComponent({ kind: 'real', id: 'a77', type: 'd3-text', source: 'update-url', parentIndex: 0, global: true }),
      pageContent({ headings: [], links: [], components: [{ kind: 'real', id: 'a77', type: 'd3-text', source: 'update-url' }] }).components,
      storableCollection({ url: 'https://www.o2.cz/x', method: 'served-html', channel: 'page', attempt: { at: 1, outcome: 'complete' },
        data: { components: [{ kind: 'real', id: 'a77', type: 'd3-text', source: 'update-url' }, { kind: 'real', id: 'a78', source: 'element-id' }] } } as never).data?.components,
    ], [
      { type: 'd3-text', parentIndex: 0, global: true, kind: 'unknown', source: 'none', reference: 'a77' },
      [{ type: 'd3-text', kind: 'unknown', source: 'none', reference: 'a77' }],
      [{ type: 'd3-text', kind: 'unknown', source: 'none', reference: 'a77' }, { kind: 'real', id: 'a78', source: 'element-id' }],
    ]],
    // Review of #39, P2: the page row never advances a component's occurrence number in X-Ray.
    ['page does not count as an occurrence', xrayOccurrences(), ['a100070 · Výskyt · 1']],
    ['sections and tracking IDs', rows, [
      { kind: 'real', id: 'a100020', type: 'module', tracking: undefined, parentIndex: undefined },
      { kind: 'derived', id: 'a100020/d3-tariff#0', type: 'd3-tariff', tracking: undefined, parentIndex: 0 },
      { kind: 'real', id: 'a100021', type: 'd3-btn', tracking: 'a100021', parentIndex: 1 },
      { kind: 'derived', id: 'a100020/d3-tariff#1', type: 'd3-tariff', tracking: undefined, parentIndex: 0 },
      { kind: 'derived', id: 'a100020/d3-infobox#0', type: 'd3-infobox', tracking: 'a100025', parentIndex: 0 },
      { kind: 'derived', id: 'a100024/d3-text#0', type: 'd3-text', tracking: undefined, parentIndex: undefined },
    ]],
    // #55: the O2 title rule only on O2 sites; indicative ranges, counted in characters, not limits.
    ['O2 rule scope', ['https://www.o2.cz/osobni', 'https://o2.cz/', 'https://o2.cz./', 'https://example.test/', 'https://o2.cz.example.test/', 'https://fakeo2.cz/', 'bad'].map(isO2),
      [true, true, true, false, false, false, false]],
    ['O2 title prefix', ['O2 | Tarify', 'O2|Tarify', 'O2 | Tarify | O2', 'Tarify | O2', 'Tarify – O2', 'Tarify', 'O2 Tarify', '  '].map(o2Title),
      ['ok', 'ok', 'duplicate', 'suffix-only', 'suffix-only', 'missing-prefix', 'missing-prefix', 'missing']],
    // Codex review of #58: any separator before a final O2 is a duplicate label; words ending in O2 are not.
    ['O2 title label at the end', ['O2 | Tarify • O2', 'O2 | Tarify · O2', 'O2 | Tarify / O2', 'O2 | Tarify, O2', 'O2 | O2', 'O2|O2',
      'O2 | Emise CO2', 'O2 | O2 TV', 'O2 | Volání v síti O2', 'O2 | Nabídka tarifů O2'.normalize('NFD'), 'Tarify • O2', 'Emise CO2'].map(o2Title),
      ['duplicate', 'duplicate', 'duplicate', 'duplicate', 'duplicate', 'duplicate', 'ok', 'ok', 'ok', 'ok', 'suffix-only', 'missing-prefix']],
    ['O2 title cut by the Collector', ['O2 | ' + 'x'.repeat(textLimit - 5), 'x'.repeat(textLimit), 'O2 | ' + 'x'.repeat(100) + ' | O2'].map(o2Title),
      ['unverified', 'missing-prefix', 'duplicate']],
    ['indicative title lengths', [0, 29, 30, 60, 61].map(n => lengthBand(n, guides.title)), ['missing', 'short', 'within', 'within', 'long']],
    ['indicative description lengths', [119, 120, 160, 161].map(n => lengthBand(n, guides.description)), ['short', 'within', 'within', 'long']],
    ['characters, not UTF-16 units', [characters('Příliš žluťoučký'), characters('O2 📱')], [16, 4]],
  ]
}

/** X-Ray Assets of a page whose ID equals its only container's ID: the container is occurrence 1. */
function xrayOccurrences() {
  const document = new DOMParser().parseFromString(`<meta name="lbxid" content="a100070"><div class="d3-x__container" id="x-a100070"></div>`, 'text/html')
  const container = document.querySelector('div')!
  // X-Ray reads live elements; the parsed document is attached to nothing, so a connected stand-in carries the box.
  const element = globalThis.document.body.appendChild(globalThis.document.createElement('div'))
  const bindings = new WeakMap<object, Element>()
  const components = componentsOf(document, 'www.o2.cz', { elements: [container], limit: 10, bind: (row) => bindings.set(row, element) })
  try {
    const data = { headings: [], images: [], components } as unknown as Parameters<typeof layersOf>[0]
    return layersOf(data, bindings).Assets.map((entry) => entry.label + ' · ' + entry.fields.find((field) => field.startsWith('Výskyt')))
  } finally { element.remove() }
}


export async function linkChecks(): Promise<Case[]> {
  const cases: Case[] = []
  const base = 'https://www.o2.cz/osobni'
  const url = base + '/oneplay'
  const doc = new DOMParser().parseFromString(`
    <header><a></a><nav class="d3-mega-menu"><a></a></nav></header>
    <main><header><a></a></header></main><footer><a></a></footer><a></a>`, 'text/html')
  const links = Array.from(doc.querySelectorAll('a'))
  cases.push(['occurrence locations', links.map(link => linkContext(link, base, '').location),
    ['header', 'mega', 'main', 'footer', 'unknown']])
  const a = links[0]
  for (const href of ['/osobni/oneplay', url + '?token=x', url + '#anchor', 'https://user@www.o2.cz/osobni/oneplay']) {
    a.setAttribute('href', href)
    cases.push(['exact address ' + href, linkContext(a, base, url).exact, href.startsWith('/')])
  }
  a.setAttribute('href', url)
  a.setAttribute('download', '')
  cases.push(['download ineligible', linkContext(a, base, url).exact, false])

  const original = window.fetch
  const calls: [string, RequestInit | undefined][] = []
  let status = 200
  window.fetch = async (target, options) => {
    calls.push([String(target), options])
    if (status === -1) throw new TypeError('network')
    return { status, type: status === 0 ? 'opaqueredirect' : 'basic' } as Response
  }
  try {
    const controller = new AbortController()
    const verify = (target: string, exact = true, granted = true) => checkLink(target, exact, async () => granted, controller.signal)
    for (const unsafe of ['http://www.o2.cz/', 'https://localhost/', 'https://127.0.0.1/', 'https://[::1]/',
      'https://www.o2.cz.test/', 'https://www.o2.cz:8443/', 'https://u:p@www.o2.cz/', url + '?id=x', url + '#x',
      url + '/remove', url + '/profile', url + '/secret', url + '//', url + '/logout', url + '/objednavka', url + '/%61', base + '/ccc', 'https://www.o2.cz/login']) {
      cases.push(['no request ' + unsafe, await verify(unsafe), 'Neověřeno'])
    }
    await verify(url, false)
    await verify(url, true, false)
    cases.push(['blocked before fetch', calls.length, 0])
    for (const [code, label] of [[200,'Dostupné'], [0,'Přesměrování'], [403,'Omezený přístup'], [429,'Omezený přístup'],
      [404,'Nenalezeno'], [405,'Neověřeno'], [503,'Chyba serveru'], [-1,'Neověřeno']] as const) {
      status = code
      cases.push(['HTTP ' + code, (await verify(url)).split(' · ')[0], label])
    }
    controller.abort()
    await verify(url)
    cases.push(['exactly one anonymous HEAD per allowed check, no retry', calls.length, 8])
    cases.push(['network boundary', calls.every(([target, init]) => target === url && init?.method === 'HEAD' &&
      init.credentials === 'omit' && init.redirect === 'manual' && init.referrerPolicy === 'no-referrer' &&
      init.cache === 'no-store' && !!init.signal), true])
  } finally { window.fetch = original }
  return cases
}

import { pdfTargets, pdfName, allowed, sizeBytes } from '../src/tools/pdf/documents'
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

import { linkContext, presentTarget } from '../src/core/collector/linkContext'
import { htmlEvidence } from '../src/core/collector/htmlEvidence'
import { checkQueue, checkLink, publicPage } from '../src/modules/inspector/linkCheck'
import { imageFormat, offerValidity, parseBound, robotsState, visibleValidity } from '../src/core/collector/profile'
import { controlOf, controlSelector, isCtaLink } from '../src/core/collector/controls'
import { analyze } from '../src/tools/seo/structuredDataAnalysis'
export { inspectIdentifiers }

type Case = [string, unknown, unknown]

function linkDiagnosticsChecks(): Case[] {
  const page = 'https://www.o2.cz/osobni'
  const sample = new DOMParser().parseFromString(`
    <a href=""></a><a href="#missing" id="link-a123"></a><a href="#found"><img alt="Logo"></a>
    <a name="found"></a><a href="#" aria-label="Menu"></a><a href="http://example.test/">Other</a>
    <a class="d3-btn" data-tracking-button-id="a345" href="/osobni/oneplay">Clean</a><a data-tracking-button-id="a456" href="/osobni/oneplay?token=private">Variant</a>
    <footer><a href="/osobni/oneplay">Footer</a></footer>`, 'text/html')
  const fields = servedFields(sample, page)
  const allRows = linkRows({ ...fields, url: page }, url => url.endsWith('/oneplay') ? { state: 'notfound', status: 404, label: 'Nenalezeno' } : undefined)
  const rows = allRows.filter(row => row.url)
  const actionFields = servedFields(new DOMParser().parseFromString(`<a href="#" aria-expanded="false">Zobrazit vše</a>
    <a href="#" aria-haspopup="dialog">Detail</a><a href="javascript:void(0)" aria-pressed="true">Méně</a><a href="" aria-expanded="true">Prázdný přepínač</a><a href="#">Bez akce</a><a href="">Prázdný</a>`, 'text/html'), page)
  const actions = linkRows({ ...actionFields, url: page })
  const many = servedFields(new DOMParser().parseFromString('<a href="/item">Same</a>'.repeat(1100) +
    '<area href="/last" alt="Last"><a href="mailto:hidden@test.invalid">Contact</a>', 'text/html'), 'https://other.example.test/catalog')
  const complete = linkRows({ ...many, url: 'https://other.example.test/catalog' }, () => undefined)
  const masked = linkRows({ ...servedFields(new DOMParser().parseFromString(
    '<a href="/item?page=1">One</a><a href="/item?page=2">Two</a><a href="/item">Three</a><a href="/item">Four</a>', 'text/html'), page), url: page })
  const rebased = servedFields(new DOMParser().parseFromString(
    '<base href="https://example.test/"><a href="/osobni"><span aria-hidden="true">icon</span></a>', 'text/html'), page)
  return [
    ['redaction cannot identify a target', masked.map(r => r.count ?? null), [null,null,2,2]],
    ['only proven targets are unique', filterRows(masked,{...initial,unique:true}).map(r => r.index), [2]],
    ['scope precedes deduplication', filterRows(masked,{...initial,unique:true,query:'Four'}).map(r => r.index), [3]],
    ['full list on another host', [complete.length, complete[0].count, many.truncated], [1102, 1100, false]],
    ['search past old limits', filterRows(complete, { ...initial, query: '/last' }).map(row => row.position), [1100]],
    ['masked action occurrence', [complete[1101].display, JSON.stringify(many).includes('hidden@test.invalid')], ['mailto:…', false]],
    ['empty first in original order', [allRows[0].display, allRows[0].issues.includes('empty')], ['Prázdné href', true]],
    ['served base resolves before eligibility', rebased.links, ['https://example.test/osobni']],
    ['hidden icon is not a name', rebased.linkDetails[0].missingName, true],
    ['empty outside HTTP evidence', fields.diagnostics.emptyLinks, 1],
    ['unnamed missing local fragment', rows[0].issues, ['name','fragment']],
    ['own CMS evidence', rows[0].detail?.cmsId, 'a123'],
    ['named anchor and image alt', rows[1].issues.includes('fragment') || rows[1].issues.includes('name'), false],
    ['placeholder with accessible name', rows[2].issues.includes('placeholder') && !rows[2].issues.includes('name'), true],
    ['HTTP target', rows[3].issues.includes('http'), true],
    ['CMS ID only for documented button', [rows[4].detail?.cmsId, rows[5].detail?.cmsId ?? null], ['a345', null]],
    ['no inherited verification on variant', rows[5].issues, []],
    ['unique after location and search', filterRows(rows, { ...initial, unique: true, place: 'footer', query: 'FOOT' }).map(r => r.index), [6]],
    ['confirmed failure', filterRows(rows, { ...initial, issue: 'broken', query: 'oneplay' }).map(r => r.index), [4,6]],
    ['old evidence has no invented diagnosis', linkRows({ url: page, links: [page] }, () => undefined)[0].issues, []],
    // #86 F5: a destination-less anchor that declares its scripted action is a toggle or a popup, never an empty target.
    ['declared actions instead of empty targets', actions.map(r => [r.detail?.action ?? null, r.issues]),
      [['toggle', []], ['popup', []], ['toggle', []], [null, ['empty']], [null, ['placeholder']], [null, ['empty']]]],
    ['empty href count unchanged', actionFields.diagnostics.emptyLinks, 2],
  ]
}

/** #74: URL profile derivations and CTA evidence with synthetic values; fixed instants, Europe/Prague. */
function profileChecks(): Case[] {
  const robots = (pairs: [string, string][], header: string | undefined, complete = true) => {
    const { index, follow, explicitIndex, conflicts, header: state } = robotsState(pairs.map(([name, content]) => ({ name, content })), header, complete)
    return { index, follow, explicitIndex, conflicts, header: state }
  }
  const validity = (from: string | undefined, to: string | undefined, now: number) => {
    const { state, daysLeft, nextChange, problems } = offerValidity(from, to, now)
    return { state, daysLeft, nextChange, problems }
  }
  const page = 'https://www.o2.cz/osobni'
  const controls = new DOMParser().parseFromString(`<form action="https://other.test/x"><button>Odeslat</button></form>
    <button aria-haspopup="dialog">Menu</button><div role="button" aria-expanded="false">Více</div>
    <button class="d3-btn" data-tracking-button-id="a123">Koupit</button><input type="button" value="Spočítat">
    <button aria-label="Zavřít" disabled>×</button><a role="button" href="/x">Not a control</a>`, 'text/html')
  const withheld = new DOMParser().parseFromString('<span id="embedded">Example<script type="application/json">{"token":"PRIVATE"}</script></span><button aria-labelledby="embedded"></button><textarea id="private">SECRET</textarea><button aria-labelledby="private"></button>' +
    '<form id="form"></form><input type="submit" form="form" value="SECRET" formaction="https://other.test/x">','text/html')
  const links = new DOMParser().parseFromString('<a class="d3-btn"></a><a class="nav-link"></a><a class="button-primary"></a><a class="actual"></a><a role="button"></a>', 'text/html')
  const product = (offer: object) => JSON.stringify({ '@type': 'Product', name: 'Tarif', offers: [{ '@type': 'Offer', price: '199', priceCurrency: 'CZK', ...offer }] })
  const check = (offer: object) => analyze([product(offer)], undefined, page, new Date(Date.UTC(2026, 11, 15, 12)))
    .products[0].offers[0].checks.filter(c => c.label.startsWith('Platnost')).map(({ label, status, data }) => ({ label, status, data }))
  return [
    ['robots default', robots([], '', true), { index: 'index', follow: 'follow', explicitIndex: false, conflicts: [], header: 'absent' }],
    ['robots header conflict', robots([['robots', 'index, follow']], 'noindex', true), { index: 'noindex', follow: 'follow', explicitIndex: true, conflicts: ['index'], header: 'present' }],
    ['googlebot none, header unavailable', robots([['googlebot', 'none']], undefined), { index: 'noindex', follow: 'nofollow', explicitIndex: true, conflicts: [], header: 'unavailable' }],
    ['incomplete robots stay unknown', robots([], undefined, false), { index: 'unknown', follow: 'unknown', explicitIndex: false, conflicts: [], header: 'unavailable' }],
    ['other agent in header ignored', robots([], 'otherbot: noindex', true).index, 'index'],
    ['scoped googlebot header', robots([], 'googlebot: noindex, nofollow', true).follow, 'nofollow'],
    ['date-only end lasts the Prague day', parseBound('2026-12-31', 'end')?.at, Date.UTC(2026, 11, 31, 23)],
    ['date-only start in summer time', parseBound('2026-07-01', 'start')?.at, Date.UTC(2026, 5, 30, 22)],
    ['local time across DST', parseBound('2026-03-29T03:30:00', 'start')?.at, Date.UTC(2026, 2, 29, 1, 30)],
    ['explicit offset', parseBound('2026-12-31T12:00:00+01:00', 'end')?.at, Date.UTC(2026, 11, 31, 11)],
    ['withheld labels and remote form owners',Array.from(withheld.querySelectorAll(controlSelector), e => controlOf(e,page)), [
      { kind:'button', name:'', nameSource:'none', action:'unknown' },
      { kind:'button', name:'', nameSource:'none', action:'unknown' },
      { kind:'submit', name:'', nameSource:'withheld', action:'submit', form:'other-origin' },
    ]],
    ['impossible and ambiguous local times', ['2026-03-29T02:30','2026-10-25T02:30','2026-02-31T12:00Z','2026-02-28T29:70']
      .every(v => parseBound(v,'start') === undefined), true],
    ['impossible date', parseBound('2026-02-30', 'end'), undefined],
    ['future until Prague midnight', validity('2026-12-16', '2026-12-31', Date.UTC(2026, 11, 15, 22, 59, 59)),
      { state: 'future', daysLeft: undefined, nextChange: Date.UTC(2026, 11, 15, 23), problems: [] }],
    ['active from Prague midnight', validity('2026-12-16', '2026-12-31', Date.UTC(2026, 11, 15, 23)),
      { state: 'active', daysLeft: 15, nextChange: Date.UTC(2026, 11, 31, 23), problems: [] }],
    ['last day', validity(undefined, '2026-12-31', Date.UTC(2026, 11, 31, 22, 59)).daysLeft, 0],
    ['ended at the boundary', validity(undefined, '2026-12-31', Date.UTC(2026, 11, 31, 23)).state, 'ended'],
    ['reversed bounds', validity('2026-12-31', '2026-12-01', Date.UTC(2026, 11, 15)), { state: 'unknown', daysLeft: undefined, nextChange: undefined, problems: ['order'] }],
    ['non-ISO end is no verdict', validity(undefined, '31.12.2026', Date.UTC(2026, 11, 15)), { state: 'unknown', daysLeft: undefined, nextChange: undefined, problems: ['invalid-end'] }],
    ['no bounds', validity(undefined, undefined, 0).state, 'unknown'],
    ['visible end date', visibleValidity('Akce platí do 31. 12. 2026')?.to?.date, '2026-12-31'],
    ['visible range inherits the year', [visibleValidity('Jen 1. 12. – 31. 12. 2026')?.from?.date, visibleValidity('Jen 1. 12. – 31. 12. 2026')?.to?.date], ['2026-12-01', '2026-12-31']],
    ['visible month names without year', visibleValidity('Nabídka od 1. prosince do 24. 12.'), {
      from: { text: 'od 1. prosince ', missingYear: true }, to: { text: 'do 24. 12.', missingYear: true }, text: 'od 1. prosince  · do 24. 12.' }],
    ['price text is no period', visibleValidity('199 Kč měsíčně'), undefined],
    ['image formats', ['data:image/svg+xml;base64,AA', 'https://x.test/a/photo.JPEG?x=1', 'https://www.o2.cz/-a1?field=data', 'https://x.test/i?fm=webp'].map(imageFormat), [
      { format: 'svg', certainty: 'declared' }, { format: 'jpg', certainty: 'guess' }, { certainty: 'unknown' }, { format: 'webp', certainty: 'guess' }]],
    ['controls read only and withheld in forms', Array.from(controls.querySelectorAll(controlSelector), e => controlOf(e, page)), [
      { kind: 'submit', name: '', nameSource: 'withheld', action: 'submit', form: 'other-origin' },
      { kind: 'button', name: 'Menu', nameSource: 'text', action: 'popup' },
      { kind: 'role-button', name: 'Více', nameSource: 'text', action: 'toggle' },
      { kind: 'button', name: 'Koupit', nameSource: 'text', action: 'unknown', cmsId: 'a123' },
      { kind: 'button', name: 'Spočítat', nameSource: 'value', action: 'unknown' },
      { kind: 'button', name: 'Zavřít', nameSource: 'label', action: 'unknown', disabled: true },
    ]],
    ['CTA links', Array.from(links.querySelectorAll('a'), isCtaLink), [true, false, true, false, true]],
    ['future offer is a notice', check({ validFrom: '2027-01-01' }), [{ label: 'Platnost nabídky (validFrom/validThrough)', status: 'warning', data: 'od 1. 1. 2027' }]],
    ['active offer and price end', check({ validThrough: '2026-12-31', priceValidUntil: '2026-12-01' }), [
      { label: 'Platnost nabídky (validFrom/validThrough)', status: 'match', data: 'do 31. 12. 2026' },
      { label: 'Platnost ceny (priceValidUntil)', status: 'mismatch', data: 'do 1. 12. 2026' }]],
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
    ...profileChecks(),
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
  const pdfDoc = new DOMParser().parseFromString(`<base href="https://docs.test/files/">
    <object data="real.pdf" href="wrong.pdf"></object><iframe src="real.pdf#page=1" href="other.pdf"></iframe>
    <iframe srcdoc="" src="ignored.pdf"></iframe><embed src="embedded.PDF" href="wrong.pdf">
    <a type="application/pdf" href="file?id=1"></a><area href="file?id=2" download="guide.pdf">
    <a href="javascript:bad.pdf"></a><a href="https://user@docs.test/book.pdf"></a>`, 'text/html')
  cases.push(['PDF sources and distinct requests', pdfTargets(pdfDoc).map(target => target.url),
    ['real.pdf', 'embedded.PDF', 'file?id=1', 'file?id=2'].map(path => 'https://docs.test/files/' + path)])
  // #42: one visible price list and three more document sections, including collapsed rows.
  const sections = [6, 15, 24, 7].map((length, section) => Array.from({ length }, (_, i) =>
    section ? '/osobni/-a' + (1000 * section + i) + '?field=data' : '/docs/' + i + '.pdf?field=data'))
  const video = sections[1][12]
  const row = (href: string) => `<tr><td class="d3-file-tables__title">Dokument
    <svg><use ${href === sections[3][0] ? 'href' : 'xlink:href'}="#o3-file-${href === video ? 'mpeg' : 'pdf'}"></use></svg></td>
    <td class="d3-file-tables__size">100 kB</td>
    <td class="d3-file-tables__download"><a href="${href}">Stáhnout</a></td></tr>`
  const table = (paths: string[]) => `<table class="d3-file-tables__table">${paths.map(row).join('')}</table>`
  const files = new DOMParser().parseFromString(`<base href="https://www.o2.cz/osobni/">
    ${sections.map((paths, i) => `<section ${i ? 'hidden' : ''}>${table(paths)}</section>`).join('')}
    ${table([sections[1][0] + '#page=2', '/login', '/data.zip', 'https://other.test/osobni/-a123?field=data',
      'https://user@www.o2.cz/osobni/-a124?field=data', 'javascript:void(0)'])}
    <a href="/osobni/-a125?field=data">Stáhnout</a>`, 'text/html')
  cases.push(['all four PDF sections without unrelated actions', pdfTargets(files, 'https://www.o2.cz/osobni/').map(target => target.url),
    sections.flat().filter(path => path !== video).map(path => 'https://www.o2.cz' + path)])
  cases.push(['a foreign document cannot opt in via base href', pdfTargets(files, 'https://other.test/').length, 6])
  cases.push(['PDF filename', pdfName('https://docs.test/a%2Fb.pdf?secret'), 'a_b.pdf'])
  // #101: name and size exactly as the page states them next to the link; nothing invented.
  const o2Rows = new DOMParser().parseFromString(`<base href="https://www.o2.cz/osobni/"><table><tbody>
    <tr><td class="d3-file-tables__title"><span><svg><use href="#o3-file-pdf" /></svg> Ceník základních služeb</span></td>
      <td class="d3-file-tables__descrition"><span>Platnost od 1.12.2026</span></td><td class="d3-file-tables__size"> 1019 kB </td>
      <td class="d3-file-tables__download"><a href="/osobni/podpora/Cenik_zakladnich_sluzeb_01_12_2026.pdf?_linka=a1625587"
        aria-label="Stáhnout soubor "><svg><use xlink:href="#o3-download"></use></svg><span>Stáhnout</span></a></td></tr>
    <tr><td class="d3-file-tables__title"><span><svg><use href="#o3-file-pdf" /></svg> Ceník O2 Hlasových služeb (vnitrostátní i mezinárodní)</span></td>
      <td class="d3-file-tables__size"> 1 MB </td><td class="d3-file-tables__download"><a href="/osobni/-a127706?field=data&amp;_linka=a453788"
        aria-label="Stáhnout soubor Ceník O2 Hlasových služeb (vnitrostátní i mezinárodní)">Stáhnout</a></td></tr>
    <tr><td class="d3-file-tables__title"><span><svg><use href="#o3-file-pdf" /></svg> Informace o paušálních náhradách</span></td>
      <td class="d3-file-tables__size"></td><td class="d3-file-tables__download"><a href="/osobni/-a127645?field=data">Stáhnout</a></td></tr>
  </tbody></table>`, 'text/html')
  cases.push(['PDF names and sizes from O2 file rows', pdfTargets(o2Rows, 'https://www.o2.cz/osobni/').map(({ title, size }) => [title, size]), [
    ['Ceník základních služeb', '1019 kB'], ['Ceník O2 Hlasových služeb (vnitrostátní i mezinárodní)', '1 MB'],
    ['Informace o paušálních náhradách', undefined]]])
  const generic = new DOMParser().parseFromString(`<base href="https://docs.test/">
    <a href="/report.pdf">Výroční zpráva 2025 (PDF, 2,4 MB)</a><a href="/report.pdf">Stáhnout</a>
    <a href="/form.pdf" title="Přihláška ke studiu">Stáhnout PDF</a>
    <a href="/tables.pdf">Stáhnout soubor Přehled poplatků [pdf]</a>
    <table><tr><th>Řád knihovny</th><td>320 KiB</td><td><a href="/rules.pdf">Download</a></td></tr></table>
    <a href="/files/navod%20k%20obsluze.pdf">Stáhnout</a><a href="/doc?id=7" type="application/pdf">PDF</a>
    <iframe src="/embedded.pdf" title="Ceník služeb"></iframe><a href="/pdf-guide.pdf">PDF průvodce pro rodiče</a>`, 'text/html')
  cases.push(['PDF names and sizes stated on a general page', pdfTargets(generic).map(({ title, size }) => [title, size]), [
    ['Výroční zpráva 2025', '2,4 MB'], ['Přihláška ke studiu', undefined], ['Přehled poplatků', undefined], ['Řád knihovny', '320 KiB'],
    [undefined, undefined], [undefined, undefined], ['Ceník služeb', undefined], ['PDF průvodce pro rodiče', undefined]]])
  // #101 review: an address is never a name, and a row describes only its own document.
  const bound = new DOMParser().parseFromString(`<base href="https://docs.test/">
    <a href="https://docs.test/t.pdf?token=TEST123">https://docs.test/t.pdf?token=TEST123</a>
    <a href="/u.pdf?token=TEST456" title="docs.test/u.pdf?token=TEST456">www.docs.test/u.pdf</a>
    <table><tr><td><a href="/a.pdf">Ceník A (PDF, 1 MB)</a></td><td><a href="/b.pdf">Stáhnout</a></td></tr>
      <tr><td><a href="/smlouva.pdf">Smlouva</a></td><td>1 MB</td><td><a href="/priloha.pdf">Příloha (PDF, 2 MB)</a></td></tr>
      <tr><td>1.</td><td>Řád školy</td><td><a href="/rad.pdf">Stáhnout</a></td></tr>
      <tr><td>Obchodní podmínky</td><td>1 MB</td><td>2 MB</td><td><a href="/op.pdf">Stáhnout</a></td></tr>
      <tr><td>Leták</td><td><a href="/letak.pdf">PDF</a> <a href="/letak.pdf">Stáhnout</a></td><td>3 MB</td></tr>
      <tr><td>https://docs.test/x.pdf?sig=SECRET</td><td><a href="/x.pdf?sig=SECRET">Stáhnout</a></td></tr></table>`, 'text/html')
  cases.push(['PDF names stay bound to their own document', pdfTargets(bound).map(({ url, title, size }) =>
    [new URL(url).pathname, title, size]), [
    ['/t.pdf', undefined, undefined], ['/u.pdf', undefined, undefined], ['/a.pdf', 'Ceník A', '1 MB'], ['/b.pdf', undefined, undefined],
    ['/smlouva.pdf', 'Smlouva', undefined], ['/priloha.pdf', 'Příloha', '2 MB'], ['/rad.pdf', 'Řád školy', undefined],
    ['/op.pdf', 'Obchodní podmínky', undefined], ['/letak.pdf', 'Leták', '3 MB'], ['/x.pdf', undefined, undefined]]])
  // #108 re-review: relative addresses with an opaque token, nested tables and foreign files in the same row.
  const related = new DOMParser().parseFromString(`<base href="https://docs.test/">
    <a href="/report.pdf?TEST123">/report.pdf?TEST123</a><a href="/r2.pdf#TEST123" title="report.pdf#TEST123">Download</a>
    <a href="/r3.pdf">./r3.pdf</a>
    <table><tr><td><table><tr><td><a href="/a.pdf">Ceník A (PDF, 1 MB)</a></td></tr></table></td>
      <td><a href="/b.pdf">Stáhnout</a></td></tr></table>
    <table><tr><td><a href="/p.docx">Podmínky DOCX</a></td><td>120 kB</td><td><a href="/q.pdf">Stáhnout</a></td></tr>
      <tr><td>Ceník R&amp;D</td><td>5 MB</td><td><a href="/rd.pdf#strana=2">Stáhnout</a></td></tr></table>`, 'text/html')
  const relatedTargets = pdfTargets(related)
  cases.push(['PDF names never come from foreign links or relative addresses', relatedTargets.map(({ url, title, size }) =>
    [new URL(url).pathname + new URL(url).search, title, size]), [
    ['/report.pdf?TEST123', undefined, undefined], ['/r2.pdf', undefined, undefined], ['/r3.pdf', undefined, undefined],
    ['/a.pdf', 'Ceník A', '1 MB'], ['/b.pdf', undefined, undefined], ['/q.pdf', undefined, undefined],
    ['/rd.pdf', 'Ceník R&D', '5 MB']]])
  // #108 re-review 2: an address made only of a query, as a download or a stated PDF type.
  const queryOnly = new DOMParser().parseFromString(`<base href="https://docs.test/doklady/">
    <a download="faktura.pdf" href="?TEST123">?TEST123</a><a type="application/pdf" href="?TEST456">?TEST456</a>
    <a href="/f.pdf">#TEST789</a><a href="/g.pdf">Příloha #2</a>`, 'text/html')
  cases.push(['PDF names never come from a query-only address', pdfTargets(queryOnly).map(({ url, title }) =>
    [url, title, pdfName(url, title)]), [
    ['https://docs.test/doklady/?TEST123', undefined, 'dokument.pdf'], ['https://docs.test/doklady/?TEST456', undefined, 'dokument.pdf'],
    ['https://docs.test/f.pdf', undefined, 'f.pdf'], ['https://docs.test/g.pdf', 'Příloha #2', 'Příloha _2.pdf']]])
  cases.push(['PDF file names from relative token addresses', relatedTargets.slice(0, 2).map(({ url, title }) => pdfName(url, title)),
    ['report.pdf', 'r2.pdf']])
  cases.push(['PDF file names never carry the query', ['https://docs.test/t.pdf?token=TEST123', 'https://docs.test/-a5?token=T']
    .map(address => pdfName(address)), ['t.pdf', '-a5.pdf']])
  cases.push(['PDF stated sizes in bytes', ['1019 kB', '1 MB', '2,4 MB', '320 KiB', '1 019 kB', '—', undefined].map(sizeBytes),
    [1019000, 1000000, 2400000, 327680, 1019000, undefined, undefined]])
  cases.push(['PDF filename from the page name', pdfName('https://www.o2.cz/osobni/-a127706?field=data', 'Ceník O2: hlasové služby'),
    'Ceník O2_ hlasové služby.pdf'])
  const access = { managed: true, grants: [{ pattern: 'https://*/*', persistent: true }], request: async () => false, revoke() {} }
  cases.push(['wildcard cannot authorize external PDFs', allowed(access, 'https://docs.test/', 'https://other.test/x.pdf'), false])
  const base = 'https://www.o2.cz/osobni'
  const url = base + '/oneplay'
  const doc = new DOMParser().parseFromString(`
    <header><a></a><nav class="d3-mega-menu"><a></a></nav></header>
    <main><header><a></a></header></main><footer><a></a></footer><a></a>`, 'text/html')
  const links = Array.from(doc.querySelectorAll('a'))
  cases.push(['occurrence locations', links.map(link => linkContext(link, base, '').location),
    ['header', 'mega', 'main', 'footer', 'unknown']])
  const a = links[0]
  // A plain fragment is never sent over HTTP; a query, credentials or a complex fragment stay ineligible.
  for (const [href, exact] of [['/osobni/oneplay', true], [url + '#anchor', true], ['/osobni/oneplay#m-tarif-a293181', true],
    [url + '?token=x', false], [url + '#a=b', false], [url + '#a/b', false], [url + '#%41', false], ['https://user@www.o2.cz/osobni/oneplay', false]] as const) {
    a.setAttribute('href', href)
    cases.push(['exact address ' + href, linkContext(a, base, url).exact, exact])
  }
  // #36: one safe presentation for tooltip, detail, copy and Link Inspector.
  for (const [href, shown] of [['/osobni/oneplay/hbo-a-max#m-tarif-a293181', 'https://www.o2.cz/osobni/oneplay/hbo-a-max#m-tarif-a293181'],
    ['/x?access_token=secret&ref=y#part', 'https://www.o2.cz/x?…#part'], ['/x?secret', 'https://www.o2.cz/x?…'],
    ['/x#token=abc', 'https://www.o2.cz/x#…'], ['https://u:p@example.com/a', 'https://example.com/a'], ['javascript:alert(1)', ''], ['mailto:a@b.cz', '']] as const) {
    cases.push(['presented target ' + href, presentTarget(href, base), shown])
  }
  a.setAttribute('href', '/osobni/oneplay/hbo-a-max#m-tarif-a293181')
  cases.push(['occurrence carries presented target', linkContext(a, base, url).display, 'https://www.o2.cz/osobni/oneplay/hbo-a-max#m-tarif-a293181'])
  // #53: the public O2 personal section is eligible; accounts, actions, files, other hosts and odd paths are not.
  for (const [address, allowed] of [['https://www.o2.cz/osobni/oneplay/hbo-a-max', true], ['https://www.o2.cz/osobni/x/-a100039', false],
    ['https://www.o2.cz/osobni/oneplay/redeem', false], ['https://www.o2.cz/osobni/volani/zmenit-tarif', false],
    ['https://www.o2.cz/osobni/123456789', false], ['https://www.o2.cz/osobni/verify/abcdef1234', false],
    ['https://www.o2.cz/osobni/oneplay/odeslat', false], ['https://www.o2.cz/osobni/ccc', false],
    ['https://o2.cz/osobni/internet/', true], ['https://www.o2.cz/', true], ['https://www.o2.cz/firmy/internet', false],
    ['https://www.o2.cz/osobni/moje-o2', false], ['https://www.o2.cz/osobni/a/b/c/d/e/f', false], ['https://www.o2.cz/osobni/Oneplay', false],
    ['https://www.o2.cz/osobni/eshop/telefony', false], ['https://www.o2.cz/osobni/a_b', false], ['https://www.o2.cz/osobni/a.pdf', false],
    ['https://www.o2.cz/osobni/prihlaseni', false], ['https://shop.o2.cz/osobni', false], ['https://www.o2.cz/osobni/--', false]] as const) {
    cases.push(['eligible ' + address, publicPage(address), allowed])
  }
  // #63: a bounded, masked text excerpt of the real element.
  const sample = new DOMParser().parseFromString(`<h4 id="t" class="d3-title" onclick="steal()" data-token="abc">Tarif <b>Max</b><script>secret()</script></h4>
    <a href="/x?session=s3cr3t#m-a1" data-user-id="42" style="background:url(/?key=private)">Text<img src="https://cdn.example.test/a.png?sig=1" alt="A" data-config="private" srcset="data:image/png,private"></a>
    <h2><textarea form="remote">private</textarea><select><option>private</option></select><output>private</output></h2>
    <form><a href="/f">Jan Novák</a><input value="heslo"></form><a id="long">${'x'.repeat(3000)}</a>`, 'text/html')
  const evidence = (selector: string) => htmlEvidence(sample.querySelector(selector)!, base).html
  cases.push(['standalone control values stay private', evidence('h2').includes('private'), false])
  cases.push(['html evidence heading', evidence('h4'), '<h4 id="t" class="d3-title" onclick="…" data-token="…">Tarif <b>Max</b><script>…</script></h4>'])
  cases.push(['html evidence link', evidence('a'), '<a href="https://www.o2.cz/x?…#m-a1" data-user-id="…" style="…">Text<img src="https://cdn.example.test/a.png?…" alt="…" data-config="…" srcset="…"></a>'])
  cases.push(['html evidence form text and value masked', evidence('form'), '<form><a href="https://www.o2.cz/f">…</a><input value="…"></form>'])
  cases.push(['html evidence bounded', htmlEvidence(sample.querySelector('#long')!, base).cut && evidence('#long').length < 400, true])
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
      url + '/remove', url + '/profile', url + '/secret', url + '//', url + '/logout', url + '/objednavka', url + '/%61', base + '/moje-o2', 'https://www.o2.cz/login', 'https://www.o2.cz/firmy']) {
      cases.push(['no request ' + unsafe, (await verify(unsafe)).state, 'unverified'])
    }
    await verify(url, false)
    await verify(url, true, false)
    cases.push(['blocked before fetch', calls.length, 0])
    for (const [code, state] of [[200,'ok'], [0,'redirect'], [301,'redirect'], [403,'restricted'], [429,'restricted'],
      [404,'notfound'], [405,'unverified'], [503,'error'], [-1,'unverified']] as const) {
      status = code
      cases.push(['HTTP ' + code, (await verify(url)).state, state])
    }
    status = 0
    cases.push(['redirect target admitted unverified', (await verify(url)).label, 'Přesměrování · cíl přesměrování neověřen'])
    controller.abort()
    await verify(url)
    cases.push(['exactly one anonymous HEAD per allowed check, no retry', calls.length, 10])
    cases.push(['network boundary', calls.every(([target, init]) => target === url && init?.method === 'HEAD' &&
      init.credentials === 'omit' && init.redirect === 'manual' && init.referrerPolicy === 'no-referrer' &&
      init.cache === 'no-store' && !!init.signal), true])
    const addresses = ['www.o2.cz','o2.cz'].flatMap(host =>
      ['oneplay', 'internet', 'volani', 'mobilni-tarify', 'televize', 'sluzby', 'oneplay/hbo-a-max'].flatMap(path =>
        ['', '/'].map(suffix => 'https://' + host + '/osobni/' + path + suffix)))
    const done: string[] = []
    const pauses: number[] = []
    status = 200
    await checkQueue([...addresses, ...addresses], new AbortController().signal, async () => true,
      (target, result) => { if (result?.state === 'ok') done.push(target) }, async ms => { pauses.push(ms) })
    cases.push(['all 28 unique requests across batches', done, addresses])
    cases.push(['paced batch boundary', pauses[24], 1000])
    const stop = new AbortController()
    const before = calls.length
    await checkQueue(addresses, stop.signal, async () => true, (_, result) => {
      if (result) stop.abort()
    }, async () => {})
    cases.push(['stop prevents next request', calls.length - before, 1])
  } finally { window.fetch = original }
  return cases
}

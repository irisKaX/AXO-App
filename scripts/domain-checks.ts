// Checks of the domain adapters with synthetic identifiers, bundled by check-bridge.mjs and run in Chrome.
import { componentIdentity } from '../src/core/domains'
import { componentsOf, inspectIdentifiers } from '../src/core/domains/inspect'
import { o2 } from '../src/core/domains/o2'

export { inspectIdentifiers }

type Case = [string, unknown, unknown]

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
  // Tracking IDs stay apart from identity: own attribute or the only link, never one of several.
  const sections = new DOMParser().parseFromString(`
    <section id="m-offer-a100020"><div class="d3-tariff"><a class="d3-btn" data-tracking-button-id="a100021">x</a></div>
    <div class="d3-tariff"><a data-tracking-button-id="a100022">x</a><a data-tracking-button-id="a100023">y</a></div>
    <div class="d3-infobox"><p><a data-tracking-button-id="a100025">z</a></p></div></section>
    <div id="o-other-a100024"><div class="d3-text"></div></div>`, 'text/html')
  const rows = componentsOf(sections, 'www.o2.cz').map(({ kind, id, type, tracking, parentIndex }) => ({ kind, id, type, tracking, parentIndex }))
  return [
    ['O2 asset ID with rendition', asset('https://www.o2.cz/osobni/-a100001?field=data2x&_linka=a900001'), { key: 'a100001', source: 'url-path', variant: 'data2x' }],
    ['O2 asset ID without a valid rendition', asset('https://www.o2.cz/-a100001?field=%3Cscript%3E'), { key: 'a100001', source: 'url-path' }],
    ['no ID inside a longer segment', asset('https://www.o2.cz/x-a100001'), null],
    ['no ID beyond 12 digits', asset('https://www.o2.cz/-a1234567890123'), null],
    ['no ID on another host', asset('https://cdn.example.test/-a100001'), null],
    ['component with its own ID', component({ id: 'm-sample-a100010', classes: ['d3-headline'], index: 0 }),
      { kind: 'real', id: 'a100010', type: 'd3-headline', source: 'element-id' }],
    ['page element with an update address', component({ classes: ['d3-update'], updateUrl: '/x/-a100011.xml?result_mode=page_element', index: 0 }),
      { kind: 'real', id: 'a100011', type: 'd3-update', source: 'update-url' }],
    ['component inside a module', component({ classes: ['d3-btn'], moduleId: 'a100010', index: 1 }),
      { kind: 'derived', id: 'a100010/d3-btn#1', type: 'd3-btn', source: 'module-position' }],
    ['component without any ID', component({ classes: ['d3-faq', 'd3-faq__item'], index: 0 }), { kind: 'unknown', type: 'd3-faq', source: 'none' }],
    ['modifier class is not a type', component({ classes: ['d3-component--hidden'], index: 0 }), { kind: 'unknown', type: undefined, source: 'none' }],
    ['public and private O2 pages', ['https://www.o2.cz/osobni/oneplay', 'https://www.o2.cz/kosik', 'http://www.o2.cz/', 'https://www.o2.cz.example.test/']
      .map((address) => o2.isPublicUrl(new URL(address))), [true, false, false, false]],
    ['identifier counts of a page', inspectIdentifiers(sample, 'www.o2.cz'), {
      adapter: 'o2', images: { real: 1, derived: 1, unknown: 1 }, components: { real: 2, derived: 2, unknown: 1 },
    }],
    ['sections and tracking IDs', rows, [
      { kind: 'real', id: 'a100020', type: 'module', tracking: undefined, parentIndex: undefined },
      { kind: 'derived', id: 'a100020/d3-tariff#0', type: 'd3-tariff', tracking: undefined, parentIndex: 0 },
      { kind: 'derived', id: 'a100020/d3-btn#0', type: 'd3-btn', tracking: 'a100021', parentIndex: 1 },
      { kind: 'derived', id: 'a100020/d3-tariff#1', type: 'd3-tariff', tracking: undefined, parentIndex: 0 },
      { kind: 'derived', id: 'a100020/d3-infobox#0', type: 'd3-infobox', tracking: 'a100025', parentIndex: 0 },
      { kind: 'derived', id: 'a100024/d3-text#0', type: 'd3-text', tracking: undefined, parentIndex: undefined },
    ]],
  ]
}

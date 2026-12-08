// Checks of the domain adapters with synthetic identifiers, bundled by check-bridge.mjs and run in Chrome.
import { componentIdentity } from '../src/core/domains'
import { inspectIdentifiers } from '../src/core/domains/inspect'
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
  ]
}

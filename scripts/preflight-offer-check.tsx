import { measured } from '../src/core/collector/coverage'
// Synthetic 0 DOM cards / 14 JSON-LD offers from the #74 acceptance scenario.
import { createElement, useMemo, useState, type ReactNode } from 'react'
import { ProfileGrid, sections, type Section } from '../src/modules/preflight/ProfileCard'
import { Picture } from '../src/modules/preflight/Preview'
import type { Finding } from '../src/modules/preflight/rules'
import { createRoot } from 'react-dom/client'
import { InspectorOffers, Offers, useOfferReport } from '../src/modules/preflight/Offers'
import { schema } from '../src/modules/preflight/schema'
import { analyze } from '../src/tools/seo/structuredDataAnalysis'

const url = 'https://www.o2.cz/osobni/fixture'
const names = ['Běžná cena měsíčně · samostatně', 'Akční cena měsíčně · bez O2 Spolu',
  'Běžná cena měsíčně · O₂ Spolu', 'Akční cena měsíčně · O2 Spolu']
const products = ['A','B','C','D'].map((id, i) => ({
  '@type':'Product', name:'Tarif ' + id,
  offers:names.slice(0,i < 2 ? 4 : 3).map((name,n) => ({
    '@type':'Offer', name, priceCurrency:'CZK', price:500 + 10 * i + n, ...(n === 1 && { validThrough:'2020-01-31' }),
  })),
}))
const structured = [JSON.stringify({ '@type':'ProductGroup', hasVariant:products })]

export function mount(withCards = false) {
  const box = document.body.appendChild(document.createElement('div'))
  box.id = 'offers-test'
  box.style.width = '350px'
  const root = createRoot(box)
  root.render(createElement(InspectorOffers,{ data:withCards ? mixed : { structured, url, offerCards:[] }, complete:true }))
  return () => { root.unmount(); box.remove() }
}

export function concealed() {
  const cards = [{ title: 'Tarif A', id:'', subtitle:'', features:[], visible:true, lines:[], priceNotes:[],
    prices:[{ label:names[0],current:'799 Kč',old:'',visible:true },{ label:names[0],current:'500 Kč',old:'',visible:false }] }]
  return analyze(structured,cards,url).products[0].offers[0].checks.find(c => c.label.startsWith('Cena ('))?.status
}

// Different labels, graph order and identity evidence across services.
const matrix = [
  ['Oneplay tarif Extra Zábava s HBO Max','Extra Zábava + HBO Max',''],
  ['O2 Tarif Mobil 20 GB','Mobil 20 GB',''],
  ['Internet MAX 500','Pevný internet 500 Mb/s','fiber500'],
  ['Internet MAX 1000','Pevný internet 1 Gb/s','fiber1000'],
]
const labels = ['Běžná cena','Akční cena (sleva z běžné ceny)','Cena v rámci balíčku O₂ Spolu',
  'Akční cena (sleva z běžné ceny O2 Spolu)']
const amounts = [599,399,549,349]
const mixed = {
  url,
  diagnostics: { invalidJson:0, emptyLinks:0, invalidLinks:0, lang:'cs', viewport:'', coverage:{
    offers:measured(matrix.length), structured:measured(1),
  } },
  structured:[JSON.stringify(matrix.map(([name,,sku],i) => ({
    '@type': i < 2 ? 'Product' : 'Service', name, ...(sku && { sku }),
    offers:labels.map((name,n) => ({ '@type':'Offer', name, priceCurrency:'CZK', price:amounts[n]+i,
      ...(n === 1 && { description:'Akční cena. Sleva z běžné ceny.', priceValidUntil:'2020-01-31' }) })),
  })))],
  offerCards:matrix.map(([,title,sku],i) => ({
    title, sku, id:'tariff-a' + i, subtitle:'', features:[], visible:true, lines:[], priceNotes:[],
    prices:['Samostatně','O₂ Spolu'].map((label,j) => ({
      label, current:(amounts[j*2+1]+i)+' Kč',old:(amounts[j*2]+i)+' Kč',visible:true,
    })),
  })).reverse(),
}

/**
 * #94 review: one view of the offers. `single`: another web with one regular standalone JSON-LD offer (I8);
 * `affected`: the Preflight list of the mixed cards (P5); `linked`: the Inspector opened from a finding (P3).
 */
export function view(kind: 'single' | 'affected' | 'linked', item?: string) {
  const data = kind === 'single' ? { url:'https://shop.example/tarif', offerCards:[], structured:[JSON.stringify({ '@type':'Product', name:'Tarif X',
    offers:{ '@type':'Offer', name:'Běžná cena samostatně', price:'300', priceCurrency:'CZK' } })] } : mixed
  function View() {
    const report = useMemo(() => schema(data.structured), [])
    const affected = kind === 'affected'
    const timing = useOfferReport(data, report, true, affected ? 'CMS Preview' : 'Live Web')
    return createElement(Offers,{ data, timing, neutral:!affected, affected, item })
  }
  const box = document.body.appendChild(document.createElement('div'))
  box.id = 'offers-test'
  const root = createRoot(box)
  root.render(createElement(View))
  return () => { root.unmount(); box.remove() }
}

/**
 * #94 review A/B: a measurement made by a section's content (as the og:image size by `Picture`) reaches the findings
 * in the default severity view, where that content is mounted but not shown.
 */
export function grouping() {
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAwAAAAICAIAAABChommAAAAEUlEQVR4nGNQcukgiBhGFQEAduVZQWv1vNAAAAAASUVORK5CYII='
  function View() {
    const [size, setSize] = useState<string>()
    const findings: Finding[] = [{ section:'Social', category:'Social', title:'Načtení obrázku v AXO', status:size ? 'Varování' : 'Neověřeno',
      evidence:size ? 'načteno ' + size : 'nenačteno', reason:'Rozměry neodpovídají značkám OG.', advice:'Sjednoťte rozměry.', subject:'og:image' }]
    const children = Object.fromEntries((Object.keys(sections) as Section[]).map(key => [key, null])) as Record<Section, ReactNode>
    children.Social = createElement(Picture, { source:'https://example.test/og.png', file:{ format:'image/png', base64:png, bytes:0 } as never,
      onSize:(width: number, height: number) => setSize(width + ' × ' + height + ' px') })
    return createElement(ProfileGrid, { findings, children, source:'snapshot', at:1 })
  }
  const box = document.body.appendChild(document.createElement('div'))
  box.id = 'grouping-test'
  const root = createRoot(box)
  root.render(createElement(View))
  return () => { root.unmount(); box.remove() }
}

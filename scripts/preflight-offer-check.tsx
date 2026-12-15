// Synthetic 0 DOM cards / 14 JSON-LD offers from the #74 acceptance scenario.
import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { InspectorOffers } from '../src/modules/preflight/Offers'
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

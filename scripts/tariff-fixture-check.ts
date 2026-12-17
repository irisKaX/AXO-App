// #74: the real Collector and tariff model on real public O2 excerpts (scripts/fixtures/o2).
// The page's own served HTML is refused, as on www.o2.cz, so animated counters come from the rendered page.
import { collectMetadata } from '../extension/collect.js'
import { cardPrices, priceRows } from '../src/modules/preflight/prices'
import { schema } from '../src/modules/preflight/schema'
import { periods } from '../src/modules/preflight/periods'

import { createElement, useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import { InspectorOffers, Offers, useOfferReport } from '../src/modules/preflight/Offers'

type Snapshot = NonNullable<Awaited<ReturnType<typeof collectMetadata>>>
let snapshot: Snapshot
// `address`: the public page the excerpt comes from; validity in Europe/Prague applies to O2 addresses only.
export async function run(address: string, now = Date.UTC(2026, 11, 16)) {
  const data = await collectMetadata(location.href)
  if (!data?.offerCards) throw new Error('no tariff cards collected')
  snapshot = { ...data,url:address }
  const rows = priceRows(data.offerCards, schema(data.structured), true)
  const timing = periods(data.offerCards, rows, address, 'Live Web', now)
  return {
    cards: data.offerCards.map(c => ({ title: c.title, visible: c.visible,
      features: c.features.map(f => `${f.value || '?'} ${f.label} (${f.source})`),
      prices: cardPrices(c, rows).map(p => `${p.text}${p.struck ? ' přeškrtnutá' : ''} · ${p.role || '?'} · ${p.plan || '?'}`) })),
    offers: rows.map(r => ({ product: r.product, price: `${r.price} ${r.currency}`, role: r.variant.role || '?', plan: r.variant.plan || '?',
      inferred: Object.keys(r.variant.inferred ?? {}).join(','), card: r.card?.title ?? '', proof: r.proof ?? '',
      compared: r.compared ? `${r.compared.same ? 'shoda' : 'rozpor'} ${r.compared.web} (${r.compared.basis})` : 'neověřeno',
      validity: timing.results.get(r)?.validity.state ?? '' })),
  }
}

// Exercise the same collected snapshot through both consumers, without collecting the test UI.
function Preview() {
  const report = useMemo(() => schema(snapshot.structured), [])
  const timing = useOfferReport(snapshot, report, !snapshot.truncated, 'CMS Preview')
  return createElement(Offers,{ data:snapshot, timing, affected:true })
}

export function mount() {
  for (const id of ['inspector','cms']) {
    const box = document.body.appendChild(document.createElement('div'))
    box.id = id
    createRoot(box).render(id === 'cms' ? createElement(Preview) :
      createElement(InspectorOffers,{ data:snapshot,complete:!snapshot.truncated }))
  }
}

/** #86: whether the last collected snapshot counts as incomplete. */
export const truncated = () => snapshot.truncated

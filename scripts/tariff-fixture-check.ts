// #74: the real Collector and tariff model on real public O2 excerpts (scripts/fixtures/o2).
// The page's own served HTML is refused, as on www.o2.cz, so animated counters come from the rendered page.
import { collectMetadata } from '../extension/collect.js'
import { cardPrices, priceRows } from '../src/modules/preflight/prices'
import { schema } from '../src/modules/preflight/schema'
import { periods } from '../src/modules/preflight/periods'
import { checkPage, outcome } from '../src/modules/preflight/rules'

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

/**
 * #94 re-review F: every Preflight check of the collected snapshot as `title · result`, for both evaluation profiles,
 * at a fixed time. Compared with scripts/fixtures/o2/preflight-reference.json, produced by the released v0.6.8.
 */
export function report(now = Date.UTC(2026, 11, 16)) {
  return Object.fromEntries((['CMS Preview', 'Live Web'] as const).map(profile => {
    const timing = periods(snapshot.offerCards, priceRows(snapshot.offerCards, schema(snapshot.structured), !snapshot.truncated), snapshot.url, profile, now)
    const findings = checkPage(snapshot, !snapshot.truncated, profile, 'indexed', undefined, undefined, schema(snapshot.structured), timing.verified)
      .filter(f => f.title !== 'HTTP dostupnost odkazů').concat(timing.findings)
    return [profile, findings.map(f => f.title + ' · ' + outcome(f)).sort()]
  }))
}

/** #94 re-review P3: the Inspector price view opened from the item of a real validity finding. */
export function linked(title: string, now = Date.UTC(2026, 11, 16)) {
  const timing = periods(snapshot.offerCards, priceRows(snapshot.offerCards, schema(snapshot.structured), !snapshot.truncated), snapshot.url, 'Live Web', now)
  const item = timing.findings.find(f => f.title.startsWith(title))?.item
  document.getElementById('linked')?.remove()
  const box = document.body.appendChild(document.createElement('div'))
  box.id = 'linked'
  createRoot(box).render(createElement(function View() {
    const report = useMemo(() => schema(snapshot.structured), [])
    return createElement(Offers, { data:snapshot, timing:useOfferReport(snapshot, report, !snapshot.truncated, 'Live Web'), neutral:true, item })
  }))
  return item
}

/** #94 re-review P5: the Preflight price list of the snapshot at a fixed time. */
export function affectedAt(now: number) {
  const timing = periods(snapshot.offerCards, priceRows(snapshot.offerCards, schema(snapshot.structured), !snapshot.truncated), snapshot.url, 'CMS Preview', now)
  const box = document.body.appendChild(document.createElement('div'))
  box.id = 'affected'
  const root = createRoot(box)
  root.render(createElement(Offers, { data:snapshot, timing, affected:true }))
  return () => { root.unmount(); box.remove() }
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

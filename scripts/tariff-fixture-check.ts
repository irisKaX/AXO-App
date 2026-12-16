// #74: the real Collector and tariff model on real public O2 excerpts (scripts/fixtures/o2).
// The page's own served HTML is refused, as on www.o2.cz, so animated counters come from the rendered page.
import { collectMetadata } from '../extension/collect.js'
import { cardPrices, priceRows } from '../src/modules/preflight/prices'
import { schema } from '../src/modules/preflight/schema'
import { periods } from '../src/modules/preflight/periods'

// `address`: the public page the excerpt comes from; validity in Europe/Prague applies to O2 addresses only.
export async function run(address: string, now = Date.UTC(2026, 11, 16)) {
  const data = await collectMetadata(location.href)
  if (!data?.offerCards) throw new Error('no tariff cards collected')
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

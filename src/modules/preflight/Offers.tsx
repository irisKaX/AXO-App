import { useState } from 'react'
import type { OfferCard } from '../../core/bridge/bridge'
import { periodText, type Period } from './periods'
import { scalar, safe } from './schema'
import type { priceRows } from './prices'

type Row = ReturnType<typeof priceRows>[number]

function Declaration({ row, period, pricePeriod }: { row: Row; period?: Period; pricePeriod?: Period }) {
  const { entity, spec, price, currency, compared, block, evidence } = row
  const terms = [entity.name, spec?.name, spec?.unitCode, spec?.billingDuration].map(scalar).map(safe).filter(Boolean)
  const amount = price || [entity.lowPrice, entity.highPrice].map(scalar).map(safe).filter(Boolean).join(' – ')
  return <div className="space-y-1 border-t border-border pt-2">
    <p>JSON-LD · <strong>{amount || 'Cena nedoložena'} {currency || '· měna nedoložena'}</strong></p>
    {!!terms.length && <p>{terms.join(' · ')}</p>}
    {pricePeriod && <p>Platnost ceny · {periodText(pricePeriod)}</p>}
    <p>Platnost nabídky · {period ? periodText(period) : 'Neověřeno'}</p>
    <p>{!compared ? 'Shoda cen · Neověřeno' : compared.same ? 'Shodná cena' : 'Rozpor v ceně'}</p>
    <details><summary className="cursor-pointer">Důkaz JSON-LD · blok {block + 1}</summary>
      <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded bg-muted p-2 text-xs">{evidence}</pre>
    </details>
  </div>
}

function Tariff({ card, period }: { card: OfferCard; period?: Period }) {
  return <>
    {card.subtitle && <p>{card.subtitle}</p>}
    {card.prices.map((price,i) => <div className="rounded bg-muted p-2" key={i}>
      <div className="text-xs">{price.label || 'Podmínky ceny nedoloženy'}{price.visible === false && ' · skrytá cena'}</div>
      <strong className="text-lg">{price.current || 'Cena nedoložena'}</strong>
      {price.old && <p>Přeškrtnutá cena · {price.old}</p>}
    </div>)}
    {card.priceNotes.map((note,i) => <p key={i}>{note}</p>)}
    <p>Platnost karty · {period ? periodText(period) : 'Neověřeno'}</p>
    <details><summary className="cursor-pointer">Důkaz z karty</summary>
      <p className="max-h-48 overflow-auto">{[card.title, card.subtitle, ...card.lines].filter(Boolean).join(' · ')}</p>
    </details>
  </>
}

export function Offers({ cards, rows, periods, pricePeriods }: { cards?: OfferCard[]; rows: Row[]; periods: Map<Row | OfferCard,Period>; pricePeriods: Map<Row,Period> }) {
  const [all, expand] = useState(false)
  const groups = [
    ...(cards ?? []).map(card => ({ card, title: card.title, offers: rows.filter(r => r.card === card) })),
    ...rows.filter(r => !r.card).map(row => ({ card: undefined, title: row.product || 'Nabídka v JSON-LD', offers: [row] })),
  ]
  if (!groups.length) return <p>V tomto snímku nejsou doložené produktové karty ani nabídky JSON-LD.</p>
  return <>
    <p>Karty · {cards?.length ?? 'Neověřeno'} · Nabídky v JSON-LD · {rows.length}</p>
    <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,20rem),1fr))]">
      {groups.slice(0, all ? groups.length : 3).map(({ card, title, offers },index) => <div key={index} className="space-y-2 rounded-lg border border-border p-3">
        <h3 className="font-semibold">{title || 'Nabídka ' + (index + 1)}{card && !card.visible && ' · skrytá'}</h3>
        {card && <Tariff card={card} period={periods.get(card)} />}
        {!offers.length && <p>Odpovídající nabídka JSON-LD nedoložena.</p>}
        {offers.map((offer,i) => <Declaration key={i} row={offer} period={periods.get(offer)} pricePeriod={pricePeriods.get(offer)} />)}
      </div>)}
    </div>
    {groups.length > 3 && <button className="ui-button ui-button-sm" aria-expanded={all}
      onClick={() => expand(!all)}>{all ? 'Zkrátit seznam' : 'Zobrazit všechny nabídky · ' + groups.length}</button>}
    <p className="text-xs text-muted-foreground">Shoda vyžaduje stejný produkt, podmínky, měnu, periodicitu a typ ceny. Správnost vůči obchodnímu ceníku vyžaduje samostatné ověření.</p>
  </>
}

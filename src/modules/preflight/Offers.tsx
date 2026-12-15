import { useState } from 'react'
import type { OfferCard } from '../../core/bridge/bridge'

export function Offers({ cards }: { cards?: OfferCard[] }) {
  const [all, expand] = useState(false)
  if (!cards?.length) return <p>V tomto snímku nejsou doložené produktové karty.</p>
  return <>
    <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,20rem),1fr))]">
      {cards.slice(0, all ? cards.length : 3).map((card,index) => <div key={index} className="space-y-2 rounded-lg border border-border p-3">
        <h3 className="font-semibold">{card.title || 'Nabídka ' + (index + 1)}{!card.visible && ' · skrytá'}</h3>
        {card.subtitle && <p>{card.subtitle}</p>}
        {card.prices.map((price,i) => <div className="rounded bg-muted p-2" key={i}>
          <div className="text-xs">{price.label}</div>
          <strong className="text-lg">{price.current || 'Cena nedoložena'}</strong>
          {price.old && <p>Původní cena · {price.old}</p>}
        </div>)}
        {card.priceNotes.map((note,i) => <p key={i}>{note}</p>)}
        <p>Platnost a shoda s JSON-LD · Neověřeno</p>
        <details><summary className="cursor-pointer">Důkaz z karty</summary>
          <p>{[card.title, card.subtitle, ...card.lines].filter(Boolean).join(' · ')}</p>
        </details>
      </div>)}
    </div>
    {cards.length > 3 && <button className="ui-button ui-button-sm" aria-expanded={all}
      onClick={() => expand(!all)}>{all ? 'Zkrátit seznam' : 'Zobrazit všechny nabídky · ' + cards.length}</button>}
  </>
}

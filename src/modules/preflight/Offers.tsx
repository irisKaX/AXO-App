import { useEffect, useMemo, useState } from 'react'
import type { OfferCard, PageMetadata } from '../../core/bridge/bridge'
import { periodText, periods } from './periods'
import { scalar, safe, schema, type Schema } from './schema'
import { priceRows } from './prices'
import type { Profile } from './rules'

type Data = Pick<PageMetadata, 'offerCards' | 'structured' | 'diagnostics' | 'url'>
type Row = ReturnType<typeof priceRows>[number]
type Timing = ReturnType<typeof periods>

export function useOfferReport(data: Data | undefined, report: Schema, complete: boolean, profile: Profile) {
  const prices = useMemo(() => priceRows(data?.offerCards, report, complete && !data?.diagnostics?.invalidJson),
    [data?.offerCards, data?.diagnostics?.invalidJson, report, complete])
  const [tick, refreshClock] = useState(0)
  const timing = useMemo(() => periods(data?.offerCards, prices, data?.url ?? '', profile, Date.now()),
    [prices, data?.offerCards, data?.url, profile, tick])
  useEffect(() => {
    if (!Number.isFinite(timing.next)) return
    const refresh = () => refreshClock(n => n + 1)
    const timer = window.setTimeout(refresh, Math.min(86400000, Math.max(1, timing.next - Date.now())))
    document.addEventListener('visibilitychange', refresh)
    return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange', refresh) }
  }, [timing])
  return timing
}

export function InspectorOffers({ data, complete }: { data: Data; complete: boolean }) {
  const report = useMemo(() => schema(data.structured), [data.structured])
  const timing = useOfferReport(data, report, complete, 'Live Web')
  if (!timing.verified.length && !data.offerCards?.length) return null
  return <Offers data={data} timing={timing} />
}

// Labels only select the presentation. They never establish a price match or a missing condition.
function dimensions(label: string) {
  const text = label.normalize('NFKC').toLowerCase()
  const bundle = /o2\s*spolu/.test(text.replace(/bez (?:balíčku )?o2\s*spolu/g, ''))
  const single = /samostatn[ěýáé]|bez (?:balíčku|o2\s*spolu)/.test(text)
  const promo = /akční|zvýhodněn|prvních \d+|první měsíc|sleva/.test(text)
  const regular = /běžná|standardní|následná|od \d+\. měsíce/.test(text)
  return {
    role: promo === regular ? '' : promo ? 'Akční' : 'Běžná',
    plan: single === bundle ? '' : bundle ? 'O2 Spolu' : 'Samostatně',
  }
}

function declaration(row: Row) {
  const { entity, spec } = row
  return [entity.name, spec?.name, entity.description, spec?.description, entity.unitCode, spec?.unitCode,
    entity.billingDuration, spec?.billingDuration].map(scalar).map(safe).filter(Boolean).join(' · ')
}

function Declaration({ row, timing }: { row: Row; timing: Timing }) {
  const { entity, price, currency, compared, block, evidence } = row
  const period = timing.results.get(row), pricePeriod = timing.pricePeriods.get(row)
  const amount = price || [entity.lowPrice, entity.highPrice].map(scalar).map(safe).filter(Boolean).join(' – ')
  return <div className="space-y-1 border-t border-border pt-2">
    <p>JSON-LD · <strong className="text-base">{amount || 'Cena nedoložena'} {currency || '· měna nedoložena'}</strong></p>
    <p>{declaration(row) || 'Podmínky ceny nedoloženy'}</p>
    {pricePeriod && <p>Platnost ceny · {periodText(pricePeriod)}</p>}
    <p>Platnost nabídky · {period ? periodText(period) : 'Neověřeno'}</p>
    <p>{!compared ? 'Shoda cen · Neověřeno' : compared.same ? 'Shodná cena' : 'Rozpor v ceně'}</p>
    <details><summary className="cursor-pointer">Důkaz JSON-LD · blok {block + 1}</summary>
      <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded bg-muted p-2 text-xs">{evidence}</pre>
    </details>
  </div>
}

type Group = { card?: OfferCard; title: string; offers: Row[] }
function products(cards: OfferCard[], rows: Row[]) {
  // Use the actual graph object, never the displayed name. Even identical names can refer to distinct products.
  const groups = new Map<object, Group>()
  for (const row of rows) {
    const key = row.owner ?? row.entity
    if (!groups.has(key)) groups.set(key, { card: row.card, title: row.product || 'Nabídka bez doloženého produktu', offers: [] })
    groups.get(key)!.offers.push(row)
  }
  const linked = new Set(rows.map(r => r.card))
  for (const card of cards) if (!linked.has(card)) groups.set(card, { card, title: card.title || 'Karta bez názvu', offers: [] })
  return [...groups.values()]
}

function CardDiagnostics({ data }: { data: Data }) {
  const d = data.diagnostics?.offers
  const cards = data.offerCards ?? (d ? [] : undefined)
  const visible = cards?.filter(c => c.visible) ?? []
  return <div className="space-y-1 text-xs text-muted-foreground">
    <p>Viditelné karty · {cards ? visible.length : 'Neověřeno'}{cards && ' · skryté ' + (cards.length - visible.length)}</p>
    {!cards ? <p>Tento zdroj neobsahuje sběr karet. Pro kontrolu viditelnosti spusťte analýzu otevřené stránky.</p>
      : !visible.length && <p>Viditelné karty nejsou doložené. {cards.length ? 'Rozpoznané karty jsou skryté.' :
        d && !d.components && !d.microdata ? 'V DOM nebyla rozpoznána tarifní komponenta ani produktová mikrodata.' :
          'Zkontrolujte dostupnost názvů a cen po načtení obsahu.'} JSON-LD samo o sobě viditelnost nedokládá.</p>}
    {d && (!visible.length || d.protected > 0) && <p>Rozpoznané komponenty · {d.components} · produkty v mikrodatech · {d.microdata} · s chráněným obsahem · {d.protected} · z nich vynecháno · {d.omitted}</p>}
    {visible.some(c => !c.prices.some(p => p.visible && p.current)) && <p>Část karet nemá čitelnou viditelnou cenu. Shoda je neověřená.</p>}
  </div>
}

export function Offers({ data, timing }: { data: Data; timing: Timing }) {
  const [role, setRole] = useState('')
  const [plan, setPlan] = useState('')
  const [all, expand] = useState(false)
  const groups = products(data.offerCards ?? [], timing.verified)
  const labels = groups.flatMap(g => [...g.offers.map(declaration), ...(g.card?.prices.map(p => p.label) ?? [])]).map(dimensions)
  const matches = (label: string) => {
    const value = dimensions(label)
    return (!role || role === value.role) && (!plan || plan === value.plan)
  }
  const filters = (axis: 'role' | 'plan', choices: string[], selected: string, select: (v: string) => void) => {
    const available = choices.filter(value => labels.some(v => v[axis] === value))
    if (!available.length) return null
    const title = axis === 'role' ? 'Cena' : 'Balíček'
    return <div role="group" aria-label={title} className="flex flex-wrap items-center gap-1">
      <strong className="mr-1">{title}</strong>
      {['', ...available].map(value => <button key={value} type="button" aria-pressed={value === selected}
        onClick={() => select(value)} className={'ui-button ui-button-sm' + (value === selected ? ' ui-button-primary' : '')}>{value || 'Vše'}</button>)}
    </div>
  }
  if (!groups.length) return <CardDiagnostics data={data} />
  return <div className="min-w-0 space-y-3 text-sm [overflow-wrap:anywhere]" data-tariffs="">
    <p>Karty v přehledu · {groups.length} · nabídky v JSON-LD · {timing.verified.length}</p>
    <CardDiagnostics data={data} />
    <div className="flex flex-wrap gap-3">
      {filters('role', ['Běžná', 'Akční'], role, setRole)}
      {filters('plan', ['Samostatně', 'O2 Spolu'], plan, setPlan)}
    </div>
    {(plan || role) && <p className="text-xs">Výběr zahrnuje jen výslovně označené varianty. Ostatní uvidíte ve volbě Vše.</p>}
    <div className="overflow-x-auto overscroll-x-contain pb-2" role="region" aria-label="Porovnání tarifů" tabIndex={0}>
      <div className="grid items-start gap-3" style={{ gridTemplateColumns: 'repeat(' + Math.min(4, groups.length) + ', minmax(15rem, 1fr))' }}>
        {groups.slice(0, all ? groups.length : 4).map(({ card, title, offers },index) => {
          const period = card && timing.results.get(card)
          const prices = card?.prices.filter(p => matches(p.label)) ?? []
          const shown = offers.filter(r => matches(declaration(r)))
          const ended = offers.filter(r => timing.results.get(r)?.validity.state === 'ended' || timing.pricePeriods.get(r)?.validity.state === 'ended')
          const conflicts = offers.filter(r => r.compared?.same === false)
          return <div key={index} data-tariff="" className="min-w-0 space-y-2 rounded-lg border border-border p-3">
            <h3 className="text-base font-semibold">{title}</h3>
            {ended.length > 0 && <p className="font-medium">Ukončená nabídka nebo cena · {ended.length}</p>}
            {conflicts.length > 0 && <p className="font-medium text-destructive">Rozpor v ceně · {conflicts.length}</p>}
            {card ? <>
              <p>DOM · {card.visible ? 'viditelná karta' : 'skrytá karta'}</p>
              {card.subtitle && <p>{card.subtitle}</p>}
              {card.features.slice(0,3).map((f,i) => <p key={i}>{f.value || '?'} {f.label}{f.source === 'html' && ' · zdrojové HTML'}</p>)}
              {prices.map((p,i) => <div className="rounded bg-muted p-2" key={i}>
                <p className="text-xs">{p.label || 'Podmínky ceny nedoloženy'}{p.visible === false && ' · skrytá cena'}</p>
                <strong className="text-lg">{p.current || 'Cena nedoložena'}</strong>
                {p.old && <p>Přeškrtnutá cena · <s>{p.old}</s></p>}
              </div>)}
              {card.priceNotes.map((note,i) => <p key={i}>{note}</p>)}
              <p>Platnost karty · {period ? periodText(period) : 'Neověřeno'}</p>
              <details><summary className="cursor-pointer">Důkaz z karty</summary>
                <p className="max-h-48 overflow-auto">{[card.title, card.subtitle, ...card.lines].filter(Boolean).join(' · ')}</p>
              </details>
            </> : <p className="text-xs text-muted-foreground">Vazba na kartu v DOM · Neověřeno</p>}
            {!offers.length && <p>Odpovídající nabídka JSON-LD nedoložena.</p>}
            {!prices.length && !shown.length && <p>Vybraná varianta není doložena.</p>}
            {shown.map((offer,i) => <Declaration key={i} row={offer} timing={timing} />)}
          </div>
        })}
      </div>
    </div>
    {groups.length > 4 && <button className="ui-button ui-button-sm" aria-expanded={all}
      onClick={() => expand(!all)}>{all ? 'Zkrátit seznam' : 'Zobrazit všechny karty · ' + groups.length}</button>}
    <p className="text-xs text-muted-foreground">Shoda vyžaduje stejný produkt, podmínky, měnu, periodicitu a typ ceny. Správnost vůči obchodnímu ceníku vyžaduje samostatné ověření.</p>
  </div>
}

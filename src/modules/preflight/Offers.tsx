import { useEffect, useMemo, useState } from 'react'
import type { OfferCard, PageMetadata } from '../../core/bridge/bridge'
import { periodText, periods } from './periods'
import { facts } from '../../tools/seo/structuredDataAnalysis'
import { list, scalar, safe, schema, type Schema } from './schema'
import { priceRows, cardPrices } from './prices'
import { normalized } from './variants'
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
  if (!timing.amounts.length && !data.offerCards?.length) return null
  return <Offers data={data} timing={timing} />
}

type Axes = { role:string; plan:string }
function variants(group: Group) {
  const buckets = new Map<string, Axes & { prices:ReturnType<typeof cardPrices>; rows:Row[] }>()
  function bucket({ role,plan }: Axes) {
    const key = plan + '/' + role
    if (!buckets.has(key)) buckets.set(key,{ plan, role, prices:[], rows:[] })
    return buckets.get(key)!
  }
  for (const row of group.offers) bucket(row.variant).rows.push(row)
  if (group.card) for (const p of cardPrices(group.card,group.offers)) bucket(p).prices.push(p)
  const order = (v: Axes) => ['Samostatně','O2 Spolu',''].indexOf(v.plan) * 3 + ['Běžná','Akční',''].indexOf(v.role)
  return [...buckets.values()].sort((a,b) => order(a) - order(b))
}

const origin = { page:'vykreslená stránka', html:'HTML ze serveru', unavailable:'nedostupné (chráněný obsah)' } as const

function Properties({ row, card }: { row?:Row; card?:OfferCard }) {
  const params = list(row?.owner?.additionalProperty).map(property => ({
    name:safe(scalar(property?.name)),
    value:[property?.value ?? property?.description, property?.unitText].map(scalar).map(safe).filter(Boolean).join(' '),
  })).filter(p => p.name || p.value)
  const description = safe(scalar(row?.owner?.description))
  const declared = [...params.map(p => [p.name,p.value].join(' ')),description].flatMap(facts)
  // #86: one comparison of each parameter: the value on the page, in JSON-LD and the result. The source is evidence.
  return <>
    {!!card?.features.length && <table className="w-full table-fixed text-left text-xs [overflow-wrap:anywhere]" aria-label="Parametry tarifu">
      <thead><tr className="text-muted-foreground"><th className="font-medium">Parametr</th><th className="font-medium">Na stránce</th>
        <th className="font-medium">JSON-LD</th><th className="font-medium">Stav</th></tr></thead>
      <tbody>{card.features.map(({ value,label },i) => {
        const [feature] = value ? facts(value + ' ' + label) : []
        const candidates = new Set(declared.filter(f => f.key === feature?.key).map(f => f.value))
        const [amount] = candidates
        const differs = feature && candidates.size === 1 && amount !== feature.value
        return <tr key={i} data-feature="" className="border-t border-border align-top">
          <td>{label}</td>
          <td><strong>{value || 'Nedostupné'}</strong></td>
          <td>{!feature ? '—' : candidates.size === 1 ? amount : candidates.size ? 'Více hodnot' : 'Neuvedeno'}</td>
          <td className={differs ? 'font-medium text-destructive' : ''}>{!value ? 'Nelze ověřit' : !feature ? 'Neporovnává se'
            : differs ? 'Rozdíl mezi zdroji' : candidates.size === 1 ? 'Shoda' : 'V JSON-LD neuvedeno'}</td>
        </tr>
      })}</tbody>
    </table>}
    {(params.length > 0 || description) && <details><summary className="cursor-pointer">Parametry v JSON-LD · {params.length}</summary>
      {description && <p className="mt-1"><span className="text-muted-foreground">Popis produktu · </span>{description}</p>}
      <dl className="mt-1 space-y-1">{params.map((p,i) => <div key={i}>
        <dt className="font-medium">{p.name || 'Bez názvu'}</dt><dd>{p.value || 'Hodnota neuvedena'}</dd>
      </div>)}</dl>
    </details>}
  </>
}

function declaration(row: Row) {
  const { entity, spec } = row
  return [entity.name, spec?.name, entity.description, spec?.description, entity.unitCode, spec?.unitCode,
    entity.billingDuration, spec?.billingDuration, entity.unitText, spec?.unitText, entity.eligibleRegion, entity.eligibleDuration,
    entity.eligibleCustomerType, spec?.priceType, entity.priceType].map(scalar).map(safe).filter(Boolean).join(' · ')
}

// #86: a card note belongs to a price only when the JSON-LD offer of that price states the same condition.
const said = (row: Row, note: string) => normalized([row.entity.name,row.entity.description].map(scalar).join(' ')).includes(normalized(note))

function Declaration({ row, timing, notes }: { row: Row; timing: Timing; notes: string[] }) {
  const { entity, price, currency, compared, block, evidence } = row
  const period = timing.results.get(row), pricePeriod = timing.pricePeriods.get(row)
  const minimum = entity.eligibleTransactionVolume as { price?:unknown; priceCurrency?:unknown } | undefined
  const amount = price || [entity.lowPrice, entity.highPrice].map(scalar).map(safe).filter(Boolean).join(' – ')
  const why = 'why' in row ? row.why : undefined
  return <div className="space-y-1 border-t border-border pt-2">
    <p>JSON-LD · <strong className="text-base">{amount || 'Cena neuvedena'} {currency || '· měna neuvedena'}</strong></p>
    {notes.map((note,i) => <p key={i} className="text-xs">Podmínka · {note}</p>)}
    <p data-comparison="" className={compared?.same === false ? 'font-medium text-destructive' : ''}>
      {!compared ? 'Shodu nelze ověřit' : compared.same ? 'Částky se shodují' : 'Rozpor v ceně · na stránce ' + compared.web}
    </p>
    {!compared && why && <p className="text-xs">{why}</p>}
    {(row.variant.inferred?.plan || compared?.basis === 'částka') &&
      <p className="text-xs">Balíček v JSON-LD odvozen podle ceny na kartě se shodnou částkou, rolí a podmínkami.</p>}
    {minimum && <p>Podmínka objemu nákupu · {safe(scalar(minimum.price))} {safe(scalar(minimum.priceCurrency))}</p>}
    {pricePeriod && <p>Platnost ceny · {periodText(pricePeriod)}</p>}
    {period && <p data-validity="" className={period.validity.state === 'ended' ? 'font-medium' : ''}>Platnost nabídky · {periodText(period)}</p>}
    {!period && !pricePeriod && row.variant.role === 'Akční' && <p className="text-xs">Termín akce není v JSON-LD uveden.</p>}
    {timing.uncertain.has(row) && <p className="text-xs">Shoda termínů s kartou není doložena.</p>}
    <details><summary className="cursor-pointer">Důkaz JSON-LD · blok {block + 1}</summary>
      <dl className="mt-1 space-y-1">
        <div><dt className="font-medium">Nabídka</dt><dd>{safe(scalar(entity.name)) || 'Bez názvu'}</dd></div>
        {scalar(entity.description) && <div><dt className="font-medium">Popis</dt><dd>{safe(scalar(entity.description))}</dd></div>}
        <div><dt className="font-medium">Podmínky ceny</dt><dd>{declaration(row) || 'Neuvedeny'}</dd></div>
        {row.spec && <div><dt className="font-medium">Specifikace ceny</dt><dd>{price} {currency}</dd></div>}
      </dl>
      <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded bg-muted p-2 text-xs">{evidence}</pre>
    </details>
  </div>
}

function CardEvidence({ card, proof, title, prices }: { card: OfferCard; proof?: string; title: string; prices: ReturnType<typeof cardPrices> }) {
  return <details><summary className="cursor-pointer">Důkaz z karty</summary>
    <dl className="mt-1 space-y-2 text-xs">
      <div><dt className="font-medium">Vazba na JSON-LD</dt><dd>{proof ? proof + ' · ' + title : 'Nedoložena'}</dd></div>
      <div><dt className="font-medium">Ceny na kartě · {prices.length}</dt>
        {prices.map((p,i) => <dd key={i}>{[p.plan || 'balíček neuveden', p.role || 'role neurčena'].join(' · ')} · {p.struck ? 'přeškrtnutá · ' : ''}{p.text || 'bez částky'}
          {p.label && <span className="text-muted-foreground"> · popisek „{p.label}“</span>}{!p.visible && ' · skrytá'}</dd>)}
      </div>
      {card.priceNotes.length > 0 && <div><dt className="font-medium">Poznámky u ceny</dt>{card.priceNotes.map((n,i) => <dd key={i}>{n}</dd>)}</div>}
      {card.features.length > 0 && <div><dt className="font-medium">Parametry a jejich zdroj</dt>
        {card.features.map((f,i) => <dd key={i}>{f.label} · {f.value || '—'} · {origin[f.source] ?? f.source}</dd>)}</div>}
    </dl>
    <details className="mt-1"><summary className="cursor-pointer text-xs">Původní text karty</summary>
      <ul className="max-h-48 list-disc overflow-auto pl-4 text-xs">{[card.title, card.subtitle, ...card.lines].filter(Boolean).map((l,i) => <li key={i}>{l}</li>)}</ul>
    </details>
  </details>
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
  for (const card of cards) if (card.visible && !linked.has(card)) groups.set(card, { card, title: card.title || 'Karta bez názvu', offers: [] })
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
  // #86: fixed choices without „Vše“; regular standalone price first.
  const [role, setRole] = useState('Běžná')
  const [plan, setPlan] = useState('Samostatně')
  const [all, expand] = useState(false)
  const groups = products(data.offerCards ?? [], timing.amounts)
  const buckets = groups.map(variants)
  // A variant whose role or plan is not documented stays visible under every choice of the unknown axis.
  const matches = (v: Axes) => (!v.role || role === v.role) && (!v.plan || plan === v.plan)
  const filters = (axis: 'role' | 'plan', choices: string[], selected: string, select: (v: string) => void) => {
    const title = axis === 'role' ? 'Cena' : 'Balíček'
    return <div role="group" aria-label={title} className="flex flex-wrap items-center gap-1">
      <strong className="mr-1">{title}</strong>
      {choices.map(value => <button key={value} type="button" aria-pressed={value === selected}
        onClick={() => select(value)} className={'ui-button ui-button-sm' + (value === selected ? ' ui-button-primary' : '')}>{value}</button>)}
    </div>
  }
  if (!groups.length) return <CardDiagnostics data={data} />
  // #86: a campaign finding shared by every card is stated once above them.
  const endedIn = groups.map(({ offers }) => offers.filter(r => timing.results.get(r)?.validity.state === 'ended' || timing.pricePeriods.get(r)?.validity.state === 'ended'))
  const common = groups.length > 1 && endedIn.every(e => e.length) ? ['nabídky v JSON-LD ' + endedIn.flat().length] : []
  return <div className="min-w-0 space-y-3 text-sm [overflow-wrap:anywhere]" data-tariffs="">
    <p>Karty v přehledu · {groups.length} · nabídky v JSON-LD · {timing.amounts.length}</p>
    <CardDiagnostics data={data} />
    <div className="flex flex-wrap gap-3">
      {filters('role', ['Běžná', 'Akční'], role, setRole)}
      {filters('plan', ['Samostatně', 'O2 Spolu'], plan, setPlan)}
    </div>
    <p className="text-xs">Varianty bez určeného balíčku nebo role se zobrazují u každé volby s označením „neurčen“.</p>
    {common.length > 0 && <p className="font-medium" data-common="">Ukončená platnost u všech karet · {common.join(', ')}</p>}
    <div className="overflow-x-auto overscroll-x-contain pb-2" role="region" aria-label="Porovnání tarifů" tabIndex={0}>
      <div className="grid items-start gap-3" style={{ gridTemplateColumns: 'repeat(' + Math.min(4, groups.length) + ', minmax(15rem, 1fr))' }}>
        {groups.slice(0, all ? groups.length : 4).map(({ card, title, offers },index) => {
          const period = card && timing.results.get(card)
          const prices = buckets[index].flatMap(b => b.prices)
          // Keep the original DOM pair available even when the regular row is filtered out.
          const originals = prices.filter(p => p.struck)
          const shown = buckets[index].filter(matches)
          const ended = common.length ? [] : endedIn[index]
          const conflicts = offers.filter(r => r.compared?.same === false)
          // A note is shown at the offer whose JSON-LD states it; otherwise once at the card, marked as unassigned.
          const notes = card?.priceNotes ?? []
          const loose = notes.filter(n => !offers.some(r => said(r,n)))
          // #86: the price right under the name, then the comparison, parameters and evidence on demand.
          return <div key={index} data-tariff="" className="min-w-0 space-y-2 rounded-lg border border-border p-3">
            <h3 className="text-base font-semibold">{card?.title || title}</h3>
            {card?.subtitle && <p>{card.subtitle}</p>}
            {ended.length > 0 && <p className="font-medium">Ukončená platnost napříč variantami · {ended.length}</p>}
            {conflicts.length > 0 && <p className="font-medium text-destructive">Rozpor v ceně · {conflicts.length}</p>}
            {!offers.length && <p>Odpovídající nabídka v JSON-LD chybí.</p>}
            {!shown.some(v => v.role === role && v.plan === plan) && <p>Vybraná varianta není na kartě ani v JSON-LD doložena.</p>}
            {shown.map(({ plan,role,prices,rows }) => <section key={plan + '/' + role} data-variant={plan + '/' + role}
              className="space-y-2 border-t border-border pt-2">
              <h4 className="font-semibold">{plan || 'Balíček neurčen'} · {role || 'Role neurčena'}</h4>
              {prices.map((p,i) => {
                const original = p.visible && !p.ambiguous && role === 'Akční' && p.period !== '?' &&
                  originals.find(old => old.index === p.index && old.role === 'Běžná' && old.period === p.period)
                return <div className="rounded bg-muted p-2" key={i}>
                  <p>Na stránce · <strong className="text-base">{p.text || 'Cena neuvedena'}</strong>
                    {original && <s className="ml-1.5 text-muted-foreground" aria-label={'Původní cena ' + original.text}>{original.text}</s>}
                  </p>
                  {!p.money && p.text && <p className="text-xs">Částka není čitelná.</p>}
                  {'inferred' in p && <p className="text-xs">Role ceny na kartě odvozena podle shodné částky v JSON-LD.</p>}
                  {!p.visible && <p className="text-xs">Cena je na stránce skrytá.</p>}
                </div>
              })}
              {rows.map((row,i) => <Declaration key={i} row={row} timing={timing} notes={notes.filter(n => said(row,n))} />)}
            </section>)}
            {loose.length > 0 && <p className="text-xs">Poznámka u ceny · {loose.join(' · ')} · ke které nabídce patří, nelze z JSON-LD doložit.</p>}
            {period && !offers.some(r => timing.results.get(r) || timing.pricePeriods.get(r)) && <p className={period.validity.state === 'ended' ? 'font-medium' : 'text-xs'}>Termín uvedený na kartě · {periodText(period)}</p>}
            <Properties row={offers[0]} card={card} />
            {card ? <CardEvidence card={card} proof={offers[0]?.proof} title={title} prices={prices} />
              : <p className="text-xs text-muted-foreground">Karta na stránce k této nabídce nebyla nalezena.</p>}
          </div>
        })}
      </div>
    </div>
    {groups.length > 4 && <button className="ui-button ui-button-sm" aria-expanded={all}
      onClick={() => expand(!all)}>{all ? 'Zkrátit seznam' : 'Zobrazit všechny karty · ' + groups.length}</button>}
    <p className="text-xs text-muted-foreground">Shoda částek nepotvrzuje platnost nabídky ani správnost vůči obchodnímu ceníku.</p>
  </div>
}

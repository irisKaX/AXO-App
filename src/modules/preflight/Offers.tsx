import { useEffect, useMemo, useState } from 'react'
import type { OfferCard, PageMetadata } from '../../core/bridge/bridge'
import { periodText, periods } from './periods'
import { facts } from '../../tools/seo/structuredDataAnalysis'
import { list, scalar, safe, schema, type Schema } from './schema'
import { priceRows, cardPrices } from './prices'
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

function Properties({ row, card }: { row?:Row; card?:OfferCard }) {
  const values = list(row?.owner?.additionalProperty).map(property =>
    [property?.name, property?.value ?? property?.description, property?.unitText].map(scalar).map(safe).filter(Boolean).join(' ')).filter(Boolean)
  const description = safe(scalar(row?.owner?.description))
  const declared = [...values,description].flatMap(facts)
  // #86: one comparison of each parameter: on the page, in JSON-LD and the result.
  return <>
    {!!card?.features.length && <table className="w-full table-fixed text-left text-xs [overflow-wrap:anywhere]" aria-label="Parametry tarifu">
      <thead><tr className="text-muted-foreground"><th className="font-medium">Parametr</th><th className="font-medium">Na stránce</th>
        <th className="font-medium">JSON-LD</th><th className="font-medium">Stav</th></tr></thead>
      <tbody>{card.features.map(({ value,label,source },i) => {
        const [feature] = value ? facts(value + ' ' + label) : []
        const candidates = new Set(declared.filter(f => f.key === feature?.key).map(f => f.value))
        const [amount] = candidates
        const differs = feature && candidates.size === 1 && amount !== feature.value
        return <tr key={i} data-feature="" className="border-t border-border align-top">
          <td>{label}</td>
          <td>{source === 'html' ? 'HTML' : 'DOM'} <strong>{value || 'Nedoloženo'}</strong></td>
          <td>{!feature ? '—' : candidates.size === 1 ? amount : candidates.size ? 'Nejednoznačné' : 'Nedoloženo'}</td>
          <td className={differs ? 'font-medium text-destructive' : ''}>{!feature ? 'Neporovnává se'
            : differs ? 'Rozdíl mezi zdroji' : candidates.size === 1 ? 'Shoda' : 'Neověřeno'}</td>
        </tr>
      })}</tbody>
    </table>}
    {(values.length > 0 || description) && <details><summary className="cursor-pointer">Parametry JSON-LD · {values.length}</summary>
      {description && <p>{description}</p>}
      {values.map((text,i) => <p key={i}>{text}</p>)}
    </details>}
  </>
}

function declaration(row: Row) {
  const { entity, spec } = row
  return [entity.name, spec?.name, entity.description, spec?.description, entity.unitCode, spec?.unitCode,
    entity.billingDuration, spec?.billingDuration, entity.unitText, spec?.unitText, entity.eligibleRegion, entity.eligibleDuration,
    entity.eligibleCustomerType, spec?.priceType, entity.priceType].map(scalar).map(safe).filter(Boolean).join(' · ')
}

function Declaration({ row, timing }: { row: Row; timing: Timing }) {
  const { entity, price, currency, compared, block, evidence } = row
  const period = timing.results.get(row), pricePeriod = timing.pricePeriods.get(row)
  const minimum = entity.eligibleTransactionVolume as { price?:unknown; priceCurrency?:unknown } | undefined
  const amount = price || [entity.lowPrice, entity.highPrice].map(scalar).map(safe).filter(Boolean).join(' – ')
  return <div className="space-y-1 border-t border-border pt-2">
    <p>JSON-LD · <strong className="text-base">{amount || 'Cena nedoložena'} {currency || '· měna nedoložena'}</strong></p>
    <p data-comparison="" className={compared?.same === false ? 'font-medium text-destructive' : ''}>
      {!compared ? 'Shoda částek · Neověřeno' : compared.same ? 'Částky se shodují' : 'Rozpor v ceně · DOM ' + compared.web}
    </p>
    {(row.variant.inferred?.plan || compared?.basis === 'částka') &&
      <p className="text-xs">Balíček v JSON-LD odvozen podle shodné částky na kartě.</p>}
    {minimum && <p>Podmínka objemu nákupu · {safe(scalar(minimum.price))} {safe(scalar(minimum.priceCurrency))}</p>}
    {pricePeriod && <p>Platnost ceny · {periodText(pricePeriod)}</p>}
    <p data-validity="" className={period?.validity.state === 'ended' ? 'font-medium' : 'text-xs'}>
      Platnost nabídky · {period ? periodText(period) : 'Neověřeno'}
    </p>
    {timing.uncertain.has(row) && <p className="text-xs">Shoda termínů s kartou není doložena.</p>}
    <details><summary className="cursor-pointer">Důkaz JSON-LD · blok {block + 1}</summary>
      <p>{declaration(row) || 'Podmínky ceny nedoloženy'}</p>
      <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded bg-muted p-2 text-xs">{evidence}</pre>
      {row.spec && <p>Specifikace ceny · {declaration(row)} · {price} {currency}</p>}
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
    <p className="text-xs">Varianty bez určeného balíčku nebo role se zobrazují u každé volby s označením „neověřen“.</p>
    {common.length > 0 && <p className="font-medium" data-common="">Ukončená platnost u všech karet · {common.join(', ')}</p>}
    <div className="overflow-x-auto overscroll-x-contain pb-2" role="region" aria-label="Porovnání tarifů" tabIndex={0}>
      <div className="grid items-start gap-3" style={{ gridTemplateColumns: 'repeat(' + Math.min(4, groups.length) + ', minmax(15rem, 1fr))' }}>
        {groups.slice(0, all ? groups.length : 4).map(({ card, title, offers },index) => {
          const period = card && timing.results.get(card)
          // Keep the original DOM pair available even when the regular row is filtered out.
          const originals = buckets[index].flatMap(b => b.prices).filter(p => p.struck)
          const shown = buckets[index].filter(matches)
          const ended = common.length ? [] : endedIn[index]
          const conflicts = offers.filter(r => r.compared?.same === false)
          // #86: the price right under the name, then parameters, validity and evidence.
          return <div key={index} data-tariff="" className="min-w-0 space-y-2 rounded-lg border border-border p-3">
            <h3 className="text-base font-semibold">{card?.title || title}</h3>
            {card?.subtitle && <p>{card.subtitle}</p>}
            {ended.length > 0 && <p className="font-medium">Ukončená platnost napříč variantami · {ended.length}</p>}
            {conflicts.length > 0 && <p className="font-medium text-destructive">Rozpor v ceně · {conflicts.length}</p>}
            {!offers.length && <p>Odpovídající nabídka JSON-LD nedoložena.</p>}
            {!shown.some(v => v.role === role && v.plan === plan) && <p>Vybraná varianta není doložena.</p>}
            {shown.map(({ plan,role,prices,rows }) => <section key={plan + '/' + role} data-variant={plan + '/' + role}
              className="space-y-2 border-t border-border pt-2">
              <h4 className="font-semibold">{plan || 'Balíček neověřen'} · {role || 'Role neověřena'}</h4>
              {prices.map((p,i) => {
                const original = p.visible && !p.ambiguous && role === 'Akční' && p.period !== '?' &&
                  originals.find(old => old.index === p.index && old.role === 'Běžná' && old.period === p.period)
                return <div className="rounded bg-muted p-2" key={i}>
                  <p>DOM · <strong className="text-base">{p.text || 'Cena nedoložena'}</strong>
                    {original && <s className="ml-1.5 text-muted-foreground" aria-label={'Původní cena ' + original.text}>{original.text}</s>}
                  </p>
                  {!p.money && p.text && <p className="text-xs">Částka není doložena.</p>}
                  {'inferred' in p && <p className="text-xs">Role ceny na kartě odvozena podle shodné částky v JSON-LD.</p>}
                  <p className="text-xs">{p.label || 'Podmínky ceny nedoloženy'}{!p.visible && ' · skrytá cena'}</p>
                </div>
              })}
              {rows.map((row,i) => <Declaration key={i} row={row} timing={timing} />)}
            </section>)}
            <Properties row={offers[0]} card={card} />
            {card ? <>
              {card.priceNotes.map((note,i) => <p key={i}>Poznámka na kartě · {note}</p>)}
              <p>Platnost karty · {period ? periodText(period) : 'Neověřeno · datum na kartě neuvedeno'}</p>
              <details><summary className="cursor-pointer">Důkaz z karty</summary>
                {offers[0]?.proof && <p>Vazba · {offers[0].proof} · {title}</p>}
                {originals.map(p => <p key={p.index}>DOM · {p.label} · přeškrtnutá · {p.text}</p>)}
                <p className="max-h-48 overflow-auto">{[card.title, card.subtitle, ...card.lines].filter(Boolean).join(' · ')}</p>
              </details>
            </> : <p className="text-xs text-muted-foreground">Vazba na kartu v DOM · Neověřeno</p>}
          </div>
        })}
      </div>
    </div>
    {groups.length > 4 && <button className="ui-button ui-button-sm" aria-expanded={all}
      onClick={() => expand(!all)}>{all ? 'Zkrátit seznam' : 'Zobrazit všechny karty · ' + groups.length}</button>}
    <p className="text-xs text-muted-foreground">Shoda částek nepotvrzuje platnost nabídky ani správnost vůči obchodnímu ceníku.</p>
  </div>
}

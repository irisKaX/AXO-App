import { offerLimits } from '../../core/collector/coverage'
import { useEffect, useMemo, useState } from 'react'
import type { OfferCard, PageMetadata } from '../../core/bridge/bridge'
import { periodText, periods } from './periods'
import { facts } from '../../tools/seo/structuredDataAnalysis'
import { list, scalar, safe, schema, type Schema } from './schema'
import { priceCoverage, priceRows, cardPrices } from './prices'
import { normalized } from './variants'
import { Dot } from './ProfileCard'
import type { Profile } from './rules'

export type Data = Pick<PageMetadata, 'offerCards' | 'structured' | 'diagnostics' | 'url'>
export type Row = ReturnType<typeof priceRows>[number]
export type Timing = ReturnType<typeof periods>

export function useOfferReport(data: Data | undefined, report: Schema, complete: boolean, profile: Profile, reference?: number) {
  const comparable = priceCoverage(complete, data?.diagnostics)
  const prices = useMemo(() => priceRows(data?.offerCards, report, comparable),
    [data?.offerCards, report, comparable])
  const [tick, refreshClock] = useState(0)
  const timing = useMemo(() => periods(data?.offerCards, prices, data?.url ?? '', profile, reference ?? Date.now()),
    [prices, data?.offerCards, data?.url, profile, tick, reference])
  useEffect(() => {
    if (reference !== undefined || !Number.isFinite(timing.next)) return
    const refresh = () => refreshClock(n => n + 1)
    const timer = window.setTimeout(refresh, Math.min(86400000, Math.max(1, timing.next - Date.now())))
    document.addEventListener('visibilitychange', refresh)
    return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange', refresh) }
  }, [timing, reference])
  return timing
}

export type Axes = { role:string; plan:string }
export function variants(group: Group) {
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

export function features(row?: Row, card?: OfferCard) {
  const params = list(row?.owner?.additionalProperty).map(property => ({
    name:safe(scalar(property?.name)),
    value:[property?.value ?? property?.description, property?.unitText].map(scalar).map(safe).filter(Boolean).join(' '),
  })).filter(p => p.name || p.value)
  const description = safe(scalar(row?.owner?.description))
  const declared = [...params.map(p => [p.name,p.value].join(' ')),description].flatMap(facts)
  const compared = (card?.features ?? []).map(({ value,label }) => {
    const [feature] = value ? facts(value + ' ' + label) : []
    const candidates = new Set(declared.filter(f => f.key === feature?.key).map(f => f.value))
    const [amount] = candidates
    return { value, label, feature, candidates, amount, differs: !!feature && candidates.size === 1 && amount !== feature.value }
  })
  return { params, description, compared }
}

export function Properties({ row, card, neutral, expanded }: { row?:Row; card?:OfferCard; neutral?: boolean; expanded?:boolean }) {
  const { params, description, compared } = features(row, card)
  // #86: one comparison of each parameter: the value on the page, in JSON-LD and the result. The source is evidence.
  return <>
    {card && offerLimits(card.coverage).map(text => <p className="text-xs" key={text}>{text}</p>)}
    {!!card?.features.length && <table className="w-full table-fixed text-left text-xs [overflow-wrap:anywhere]" aria-label="Parametry tarifu">
      <thead><tr className="text-muted-foreground"><th className="font-medium">Parametr</th><th className="font-medium">Na stránce</th>
        <th className="font-medium">JSON-LD</th><th className="font-medium">Stav</th></tr></thead>
      <tbody>{compared.map(({ value,label,feature,candidates,amount,differs },i) => {
        return <tr key={i} data-feature="" className="border-t border-border align-top">
          <td>{label}</td>
          <td><strong>{value || 'Nedostupné'}</strong></td>
          <td>{!feature ? '—' : candidates.size === 1 ? amount : candidates.size ? 'Více hodnot' : 'Neuvedeno'}</td>
          <td className={differs ? neutral ? 'font-medium' : 'font-medium text-destructive' : ''}>{!value ? 'Nelze ověřit' : !feature ? 'Neporovnává se'
            : differs ? 'Rozdíl mezi zdroji' : candidates.size === 1 ? 'Shoda' : candidates.size ? 'Více hodnot v JSON-LD' : 'V JSON-LD nedoloženo'}</td>
        </tr>
      })}</tbody>
    </table>}
    {(params.length > 0 || description) && <details className="astra-props" open={expanded}><summary className="cursor-pointer">Parametry v JSON-LD <b>{params.length}</b></summary>
      {description && <p className="mt-1"><span className="text-muted-foreground">Popis produktu · </span>{description}</p>}
      <dl className="mt-1 space-y-1">{params.map((p,i) => <div key={i}>
        <dt className="font-medium">{p.name || 'Bez názvu'}</dt><dd>{p.value || 'Hodnota neuvedena'}</dd>
      </div>)}</dl>
    </details>}
  </>
}

function declaration(row: Row) {
  const { entity, spec } = row
  // Name and description are shown on their own; here only the further terms.
  return [spec?.name, spec?.description, entity.unitCode, spec?.unitCode,
    entity.billingDuration, spec?.billingDuration, entity.unitText, spec?.unitText, entity.eligibleRegion, entity.eligibleDuration,
    entity.eligibleCustomerType, spec?.priceType, entity.priceType].map(scalar).map(safe).filter(Boolean).join(' · ')
}

// #86: a card note belongs to a price only when the JSON-LD offer of that price states the same condition.
export const said = (row: Row, note: string) => normalized([row.entity.name,row.entity.description].map(scalar).join(' ')).includes(normalized(note))

/** The JSON-LD amount, as prominent as the price on the page beside it (#86). */
export function Declared({ row }: { row: Row }) {
  const { entity, price, currency } = row
  const amount = price || [entity.lowPrice, entity.highPrice].map(scalar).map(safe).filter(Boolean).join(' – ')
  return <div className="space-y-1 rounded bg-muted p-2" data-declared="">
    <p className="text-xs text-muted-foreground">V JSON-LD</p>
    <p><strong className="text-base">{amount || 'Cena neuvedena'} {currency || '· měna neuvedena'}</strong></p>
  </div>
}

export function Declaration({ row, timing, notes, neutral }: { row: Row; timing: Timing; notes: string[]; neutral?: boolean }) {
  const { entity, price, currency, compared, block, evidence } = row
  const period = timing.results.get(row), pricePeriod = timing.pricePeriods.get(row)
  const minimum = entity.eligibleTransactionVolume as { price?:unknown; priceCurrency?:unknown } | undefined
  const why = 'why' in row ? row.why : undefined
  const name = safe(scalar(entity.name)), description = safe(scalar(entity.description))
  const terms = declaration(row)
  const review = timing.reviews.get(row)
  const status = timing.priceStatus(row)
  return <div className="space-y-1">
    <p data-comparison="" className={'flex items-start gap-2 ' + (compared?.same === false ? neutral || review ? 'font-medium' : 'font-medium text-destructive' : '')}>
      {!neutral && <span className="mt-1.5"><Dot status={status} /></span>}
      <span>{!compared ? neutral ? 'Přiřazení ke kartě nelze doložit' : 'Shodu nelze ověřit' : compared.same ? 'Částky se shodují'
        : (neutral || review ? 'Částky se liší' : 'Rozpor v ceně') + ' · na stránce ' + compared.web}</span>
    </p>
    {!compared && why && <p className="text-xs">{why}</p>}
    {(row.variant.inferred?.plan || compared?.basis === 'částka') &&
      <p className="text-xs text-muted-foreground">Balíček v JSON-LD neuveden, určen podle ceny na kartě se shodnou částkou, rolí a podmínkami.</p>}
    {notes.map((note,i) => <p key={i} className="text-xs">Podmínka · {note}</p>)}
    {minimum && <p>Podmínka objemu nákupu · {safe(scalar(minimum.price))} {safe(scalar(minimum.priceCurrency))}</p>}
    {pricePeriod && <p>Platnost ceny · {periodText(pricePeriod)}</p>}
    {period && <p data-validity="" className={period.validity.state === 'ended' ? 'font-medium' : ''}>Platnost nabídky · {periodText(period)}</p>}
    {timing.missingTerms.has(row) && <p className="text-xs">{timing.missingTerms.get(row)}</p>}
    {review && <p className="text-xs">K ověření · {review}</p>}
    {timing.conflicts.has(row) && <p className="text-xs">{timing.conflicts.get(row)}</p>}
    <details><summary className="cursor-pointer text-xs">Zdrojová data nabídky</summary>
      <dl className="mt-1 space-y-1 text-xs">
        <div><dt className="font-medium">Název nabídky</dt><dd>{name || 'Neuveden'}</dd></div>
        {description && description !== name && <div><dt className="font-medium">Popis</dt><dd>{description}</dd></div>}
        {terms && <div><dt className="font-medium">Další podmínky</dt><dd>{terms}</dd></div>}
        {row.spec && <div><dt className="font-medium">Cena ze specifikace</dt><dd>{price} {currency}</dd></div>}
      </dl>
      <details className="mt-1"><summary className="cursor-pointer text-xs">Zápis JSON-LD (blok {block + 1} na stránce)</summary>
        <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded bg-muted p-2 text-xs">{evidence}</pre>
      </details>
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

export type Group = { card?: OfferCard; title: string; offers: Row[] }
export function products(cards: OfferCard[], rows: Row[]) {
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

export function CardDiagnostics({ data }: { data: Data }) {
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

/** #94 I8: the price comparison as Page Inspector shows it: facts only, live-web timing, no verdict colours. */
export function InspectorOffers({ data, complete }: { data: Data; complete: boolean }) {
  const report = useMemo(() => schema(data.structured), [data.structured])
  const timing = useOfferReport(data, report, complete, 'Live Web')
  if (!timing.amounts.length && !data.offerCards?.length) return null
  return <Offers data={data} timing={timing} neutral />
}

/** A validity that needs attention: ended, not yet started, unreadable or not determinable (#94 P5). */
const pending = (p?: { validity: { state: string; problems: unknown[]; daysLeft?: number } }) =>
  !!p && (p.validity.problems.length > 0 || ['ended','future','unknown'].includes(p.validity.state) || p.validity.daysLeft === 0)

/**
 * Tariff and offer cards compared with JSON-LD. Page Inspector (#94 I8) shows the whole matrix with `neutral`: facts
 * without result colours, and only the variant values the evidence documents. Preflight shows it with results and,
 * with `affected` (#94 P5), only the cards and variants with a difference, an unverified price or a validity to check.
 * `item` (#94 P3) opens one product and variant from a Preflight finding.
 */
export function Offers({ data, timing, neutral, affected, item }: { data: Data; timing: Timing; neutral?: boolean; affected?: boolean; item?: string }) {
  const [, itemPlan = '', itemRole = '', itemProduct] = item?.match(/^offer:([^/]*)\/([^/]*)\/(.*)$/) ?? []
  const all = products(data.offerCards ?? [], timing.amounts).map(group => ({ ...group, buckets: variants(group) }))
  const index = itemProduct ? all.findIndex(g => g.title === itemProduct || g.card?.title === itemProduct) : -1
  // #94 re-review P3: the term of a card (offer://title) belongs to its variant only when the card shows exactly one
  // current price; then that variant opens. With more prices the card evidence stays without a guessed variant.
  const cardTerm = !!item?.startsWith('offer://')
  const [single] = (() => {
    if (!cardTerm || index < 0) return []
    const current = all[index].buckets.flatMap(v => v.prices.filter(p => p.visible && !p.struck).map(() => v))
    return current.length === 1 ? current : []
  })()
  // #86: fixed choices without „Vše“; regular standalone price first.
  const [chosenRole, setRole] = useState(itemRole || single?.role || 'Běžná')
  const [chosenPlan, setPlan] = useState(itemPlan || single?.plan || 'Samostatně')
  const [expanded, expand] = useState(index >= 4)
  // #94 P5: a card price without its own JSON-LD offer, an unpaired offer, a difference or a validity to check.
  const unpaired = (group: typeof all[number], p: ReturnType<typeof cardPrices>[number]) => p.visible !== false && !p.struck &&
    !group.offers.some(r => r.compared && !r.compared.struck && r.compared.index === p.index)
  const open = (group: typeof all[number], v: typeof all[number]['buckets'][number]) =>
    v.rows.some(r => !r.compared || !r.compared.same || pending(timing.results.get(r)) || pending(timing.pricePeriods.get(r)) || timing.conflicts.has(r) || timing.missingTerms.has(r))
    || v.prices.some(p => unpaired(group, p))
  const groups = affected ? all.map(g => ({ ...g, buckets: g.buckets.filter(v => open(g, v)) }))
    .filter(g => g.buckets.length || !g.offers.length || (g.card && offerLimits(g.card.coverage).length > 0) || pending(g.card && timing.results.get(g.card))
      || features(g.offers[0], g.card).compared.some(f => f.differs)) : all
  // Inspector: only the values of an axis the evidence documents (e.g. no O2 Spolu on another web) are offered.
  const documented = (axis: 'role' | 'plan', choices: string[]) => neutral
    ? choices.filter(c => groups.some(g => g.buckets.some(v => v[axis] === c))) : choices
  const roles = affected ? [] : documented('role', ['Běžná', 'Akční']), plans = affected ? [] : documented('plan', ['Samostatně', 'O2 Spolu'])
  const role = roles.includes(chosenRole) || !roles.length ? chosenRole : roles[0]
  const plan = plans.includes(chosenPlan) || !plans.length ? chosenPlan : plans[0]
  // A variant whose role or plan is not documented stays visible under every choice of the unknown axis.
  const matches = (v: Axes) => affected || ((!v.role || role === v.role) && (!v.plan || plan === v.plan))
  const filters = (axis: 'role' | 'plan', choices: string[], selected: string, select: (v: string) => void) => {
    const title = axis === 'role' ? 'Cena' : 'Balíček'
    return <div role="group" aria-label={title} className="flex flex-wrap items-center gap-1">
      <strong className="mr-1">{title}</strong>
      {choices.map(value => <button key={value} type="button" aria-pressed={value === selected}
        onClick={() => select(value)} className={'ui-button ui-button-sm' + (value === selected ? ' ui-button-primary' : '')}>{value}</button>)}
    </div>
  }
  if (!all.length) return <CardDiagnostics data={data} />
  if (affected && !groups.length) return <div className="space-y-2 text-sm" data-tariffs="" data-affected="0">
    <p>Žádná nabídka nemá rozdíl mezi zdroji, neověřenou cenu ani platnost k ověření · karty v přehledu · {all.length}</p>
    <CardDiagnostics data={data} />
  </div>
  // #86: a campaign finding shared by every card is stated once above them.
  const endedIn = groups.map(({ offers }) => offers.filter(r => timing.results.get(r)?.validity.state === 'ended' || timing.pricePeriods.get(r)?.validity.state === 'ended'))
  const common = groups.length > 1 && endedIn.every(e => e.length) ? ['nabídky v JSON-LD ' + endedIn.flat().length] : []
  return <div className="min-w-0 space-y-3 text-sm [overflow-wrap:anywhere]" data-tariffs="" {...(affected ? { 'data-affected': groups.length } : {})}>
    {affected ? <p>Nabídky s nálezem · {groups.length} z {all.length} karet · bez nálezu se nezobrazují; úplné porovnání všech variant je v Page Inspectoru.</p>
      : <p>Karty v přehledu · {groups.length} · nabídky v JSON-LD · {timing.amounts.length}</p>}
    <CardDiagnostics data={data} />
    {!affected && <>
      <div className="flex flex-wrap gap-3">
        {roles.length > 0 && filters('role', roles, role, setRole)}
        {plans.length > 0 && filters('plan', plans, plan, setPlan)}
      </div>
      <p className="text-xs">Varianty bez určeného balíčku nebo role se zobrazují u každé volby s označením „neurčen“.</p>
    </>}
    {common.length > 0 && <p className="font-medium" data-common="">Ukončená platnost u všech karet · {common.join(', ')}</p>}
    <div className="overflow-x-auto overscroll-x-contain pb-2" role="region" aria-label="Porovnání tarifů" tabIndex={0}>
      <div className="grid items-start gap-3" style={{ gridTemplateColumns: 'repeat(' + Math.min(4, groups.length) + ', minmax(15rem, 1fr))' }}>
        {groups.slice(0, expanded ? groups.length : 4).map(({ card, title, offers, buckets },index) => {
          const period = card && timing.results.get(card)
          const prices = buckets.flatMap(b => b.prices)
          // Keep the original DOM pair available even when the regular row is filtered out.
          const originals = prices.filter(p => p.struck)
          const shown = buckets.filter(matches)
          const ended = common.length ? [] : endedIn[index]
          const conflicts = offers.filter(r => timing.priceStatus(r) === 'Chyba')
          // A note is shown at the offer whose JSON-LD states it; otherwise once at the card, marked as unassigned.
          const notes = card?.priceNotes ?? []
          const loose = notes.filter(n => !offers.some(r => said(r,n)))
          // #86: the price right under the name, then the comparison, parameters and evidence on demand.
          const target = index === groups.findIndex(g => g.title === itemProduct || g.card?.title === itemProduct)
          return <div key={index} data-tariff="" {...(target ? { 'data-item': item, tabIndex: -1 } : {})} className="min-w-0 scroll-mt-6 space-y-2 rounded-lg border border-border p-3 focus-visible:outline-2">
            <h3 className="text-base font-semibold">{card?.title || title}</h3>
            {card?.subtitle && <p>{card.subtitle}</p>}
            {ended.length > 0 && <p className="font-medium">Ukončená platnost napříč variantami · {ended.length}</p>}
            {conflicts.length > 0 && <p className={neutral ? 'font-medium' : 'font-medium text-destructive'}>{neutral ? 'Částky se liší' : 'Rozpor v ceně'} · {conflicts.length}</p>}
            {!offers.length && <p>Odpovídající nabídka v JSON-LD chybí.</p>}
            {!affected && !shown.some(v => (v.role === role || !roles.length) && (v.plan === plan || !plans.length)) && <p>Vybraná varianta není na kartě ani v JSON-LD doložena.</p>}
            {shown.map(({ plan,role,prices,rows }) => <section key={plan + '/' + role} data-variant={plan + '/' + role}
              className="space-y-2 border-t border-border pt-2">
              <h4 className="font-semibold">{plan || 'Balíček neurčen'} · {role || 'Role neurčena'}</h4>
              <div className="grid grid-cols-2 gap-2">
                {prices.map((p,i) => {
                  const original = p.visible && !p.ambiguous && role === 'Akční' && p.period !== '?' &&
                    originals.find(old => old.index === p.index && old.role === 'Běžná' && old.period === p.period)
                  return <div className="rounded bg-muted p-2" key={i}>
                    <p className="text-xs text-muted-foreground">Na stránce</p>
                    <p><strong className="text-base">{p.text || 'Cena neuvedena'}</strong>
                      {original && <s className="ml-1.5 text-muted-foreground" aria-label={'Původní cena ' + original.text}>{original.text}</s>}
                    </p>
                    {!p.money && p.text && <p className="text-xs">Částka není čitelná.</p>}
                    {'inferred' in p && <p className="text-xs">Role určena podle {p.inferred.byAmount ? 'shodné částky' : 'jediné běžné ceny této varianty'} v JSON-LD.</p>}
                    {!p.visible && <p className="text-xs">Cena je na stránce skrytá.</p>}
                  </div>
                })}
                {!prices.length && <div className="rounded border border-dashed border-border p-2 text-xs">Na kartě tato cena není.</div>}
                {rows.map((row,i) => <Declared key={i} row={row} />)}
                {!rows.length && <div className="rounded border border-dashed border-border p-2 text-xs">V JSON-LD tato nabídka není.</div>}
              </div>
              {rows.map((row,i) => <Declaration key={i} row={row} timing={timing} neutral={neutral} notes={notes.filter(n => said(row,n))} />)}
            </section>)}
            {loose.length > 0 && <p className="text-xs">Poznámka u ceny · {loose.join(' · ')} · ke které nabídce patří, nelze z JSON-LD doložit.</p>}
            {period && (target && cardTerm || offers.some(r => timing.reviews.has(r) || timing.conflicts.has(r)) || !offers.some(r => timing.results.get(r) || timing.pricePeriods.get(r))) && <p data-card-term=""
              className={period.validity.state === 'ended' ? 'font-medium' : 'text-xs'}>Termín uvedený na kartě · {periodText(period)}
              {target && cardTerm && (single ? ' · varianta ' + (single.plan || 'balíček neurčen') + ' · ' + (single.role || 'role neurčena')
                : ' · karta uvádí více cen, ke které variantě termín patří, nelze z karty doložit')}</p>}
            <Properties row={offers[0]} card={card} neutral={neutral} />
            {card ? <CardEvidence card={card} proof={offers[0]?.proof} title={title} prices={prices} />
              : <p className="text-xs text-muted-foreground">Karta na stránce k této nabídce nebyla nalezena.</p>}
          </div>
        })}
      </div>
    </div>
    {groups.length > 4 && <button className="ui-button ui-button-sm" aria-expanded={expanded}
      onClick={() => expand(!expanded)}>{expanded ? 'Zkrátit seznam' : 'Zobrazit všechny karty · ' + groups.length}</button>}
    <p className="text-xs text-muted-foreground">Shoda částek nepotvrzuje platnost nabídky ani správnost vůči obchodnímu ceníku.</p>
  </div>
}

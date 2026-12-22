import { offerLimits } from '../../core/collector/coverage'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Camera, CalendarDays, Check, Equal, EqualNot, Search, CircleHelp, Download, Square, CircleMinus, CircleSlash, LayoutGrid, Table2, X } from 'lucide-react'
import { CardDiagnostics, Declaration, Declared, Properties, features, products, said, variants, type Data, type Group, type Row, type Timing } from '../preflight/Offers'
import { safe, scalar } from '../preflight/schema'
import { CodeView } from './CodeView'
import type { BridgePort } from '../../core/bridge/bridge'
import { takeScreenshot } from '../../core/bridge/screenshot'
import { downloadImage } from '../../core/services/webp'
import { Segmented } from './InspectorHeadings'
import './commerce.css'
import { useSectionSummary } from './summary'

type Bucket = ReturnType<typeof variants>[number]
type Product = Group & { buckets: Bucket[] }
type Result = 'match' | 'differs' | 'missingPage' | 'missingJson' | 'unassigned' | 'none'
/** #94 I8: the per-variant result as text and icon; Page Inspector states facts without verdict colours. */
const results: Record<Result, { label: string; icon: typeof Check }> = {
  match: { label: 'Shoda částek', icon: Check },
  differs: { label: 'Rozdíl částek', icon: X },
  missingPage: { label: 'Chybí na stránce', icon: CircleMinus },
  missingJson: { label: 'Chybí v JSON-LD', icon: CircleMinus },
  unassigned: { label: 'Nelze přiřadit', icon: CircleHelp },
  none: { label: 'Nedoloženo', icon: CircleSlash },
}
// The variant's price on the page: a current one first; a crossed-out regular price still documents the regular variant.
const current = (bucket?: Bucket) => (bucket?.prices.filter(p => p.visible !== false) ?? []).sort((a, b) => Number(!!a.struck) - Number(!!b.struck))
function resultOf(bucket?: Bucket): Result {
  const prices = current(bucket), rows = bucket?.rows ?? []
  // A text without an amount ("Výhodněji") cannot be paired with any offer.
  if (!rows.length) return prices.some(p => p.money) ? 'missingJson' : prices.length ? 'unassigned' : 'none'
  if (!prices.length) return 'missingPage'
  if (rows.some(r => r.compared?.same === false)) return 'differs'
  return rows.some(r => !r.compared) ? 'unassigned' : 'match'
}
function PeriodSummary({ bucket, timing, card }: { bucket?: Bucket; timing: Timing; card?: Product['card'] }) {
  const rows = bucket?.rows ?? []
  const [price] = current(bucket)
  const period = card && !price?.struck && price?.money ? timing.results.get(card) : undefined
  const lines = new Map<string, string>()
  function add(where: string, value: NonNullable<typeof period>) {
    const { state, ends, starts } = value.validity
    const date = (bound: typeof ends) => bound?.dateOnly
      ? new Date(bound.raw + 'T12:00Z').toLocaleDateString('cs-CZ',{timeZone:'UTC'}) : bound?.raw
    const wording = state === 'ended' ? 'skončila ' + date(ends)
      : state === 'future' ? 'začne ' + date(starts)
      : state === 'active' ? ends ? 'platí do ' + date(ends) : 'platí od ' + date(starts)
      : 'platnost nelze ověřit'
    lines.set(where + ' · ' + wording, state)
  }
  for (const row of rows) {
    const offer = timing.results.get(row), pricePeriod = timing.pricePeriods.get(row)
    if (offer) add('Nabídka v JSON-LD', offer)
    if (pricePeriod) add('Cena v JSON-LD', pricePeriod)
    const issue = timing.conflicts.get(row) ?? timing.reviews.get(row)
    if (issue) lines.set(issue, 'unknown')
  }
  if (period) add('Karta',period)
  if (price && !price.money) return <span className="astra-dates"><b>Bez částky nelze porovnat</b></span>
  if (!lines.size) return <span>{rows.length || price ? 'Platnost neuvedena' : 'Bez doložené varianty'}</span>
  if (!period && price && !price.struck) lines.set('Na kartě chybí termín', 'missing')
  if (period && rows.length && !rows.some(r => timing.results.has(r) || timing.pricePeriods.has(r))) lines.set('V JSON-LD chybí termín', 'missing')
  return <span className="astra-dates">{[...lines].map(([text,state]) => <span key={text} data-period={state}>{text}</span>)}</span>
}
function Status({ result }: { result: Result }) {
  const { label, icon: Icon } = results[result]
  return <span className="status-chip" data-result={result}><Icon className="size-3.5" aria-hidden />{label}</span>
}
const amountOf = (row: Row) => row.price ? row.price + (row.currency ? ' ' + (row.currency === 'CZK' ? 'Kč' : row.currency) : '')
  : [row.entity.lowPrice, row.entity.highPrice].map(scalar).map(safe).filter(Boolean).join(' – ') || 'Neuvedeno'
const label = (plan: string) => plan === 'O2 Spolu' ? 'O₂ Spolu' : plan

/**
 * #94 I8: four product cards per row on desktop or a comparison table; both keep the price (Běžná/Akční) and
 * package (Samostatně/O₂ Spolu) choice. A product opens a detail with three tabs: prices and validity per variant,
 * product parameters, and the source data (card text and JSON-LD side by side). The comparison logic is shared with Preflight.
 */
export function InspectorOffers({ data, timing, item, screenshots }: { data: Data; timing: Timing; item?: string; screenshots?: BridgePort }) {
  const [, itemPlan = '', itemRole = '', itemProduct] = item?.match(/^offer:([^/]*)\/([^/]*)\/(.*)$/) ?? []
  const all: Product[] = useMemo(() => products(data.offerCards ?? [], timing.amounts).map(group => ({ ...group, buckets: variants(group) })), [data.offerCards, timing.amounts])
  const linked = itemProduct ? all.findIndex(g => g.title === itemProduct || g.card?.title === itemProduct) : -1
  const [role, setRole] = useState(itemRole || 'Běžná')
  const [plan, setPlan] = useState(itemPlan || 'Samostatně')
  const [layout, setLayout] = useState<'cards' | 'table'>('cards')
  const [filter, setFilter] = useState<Result>()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(linked >= 0 ? linked : undefined)
  const documented = (axis: 'role' | 'plan', choices: string[]) => choices.filter(c => all.some(g => g.buckets.some(v => v[axis] === c)))
  const roles = documented('role', ['Běžná', 'Akční']), plans = documented('plan', ['Samostatně', 'O2 Spolu'])
  const chosen = { role: roles.includes(role) || !roles.length ? role : roles[0], plan: plans.includes(plan) || !plans.length ? plan : plans[0] }
  // A variant whose role or package is undetermined matches every choice of that axis.
  const bucketOf = (product: Product) => product.buckets.find(v => v.role === chosen.role && v.plan === chosen.plan)
    ?? product.buckets.find(v => (!v.role || v.role === chosen.role) && (!v.plan || v.plan === chosen.plan))
  const counts: Partial<Record<Result, number>> = {}
  const productsForSelection = all.map((product, index) => {
    const bucket = bucketOf(product), result = resultOf(bucket)
    counts[result] = (counts[result] ?? 0) + 1
    return { product, index, bucket, result }
  })
  const groups = (Object.keys(results) as Result[]).filter(r => counts[r])
  const needle = query.trim().toLocaleLowerCase('cs')
  const visible = productsForSelection.filter(({ product, result }) => (!filter || filter === result) &&
    (!needle || [product.title, product.card?.title].some(text => text?.toLocaleLowerCase('cs').includes(needle))))
  useSectionSummary(all.length ? `Produkty ${all.length}   /   Viditelné karty ${data.offerCards?.filter(c => c.visible).length ?? '—'}   /   Nabídky v JSON-LD ${timing.amounts.length}` : '')
  if (!all.length) return <CardDiagnostics data={data} />
  if (open !== undefined && all[open]) return <OfferDetail product={all[open]} timing={timing} item={open === linked ? item : undefined}
    onBack={() => setOpen(undefined)} screenshots={screenshots} />
  const summary = (product: Product) => product.card?.features.slice(0, 2).map(f => [f.value, f.label].filter(Boolean).join(' ')).join(' · ')
  return <div className="space-y-3 text-sm" data-tariffs="">
    <div className="inspector-filters flex flex-wrap items-center gap-x-4 gap-y-2">
      {roles.length > 0 && <span className="flex items-center gap-2"><span className="text-xs text-muted-foreground">Cena</span>
        <Segmented label="Cena" value={chosen.role} options={Object.fromEntries(roles.map(r => [r, r]))} onChange={v => { setRole(v); setFilter(undefined) }} /></span>}
      {plans.length > 0 && <span className="flex items-center gap-2"><span className="text-xs text-muted-foreground">Balíček</span>
        <Segmented label="Balíček" value={chosen.plan} options={Object.fromEntries(plans.map(p => [p, label(p)]))} onChange={v => { setPlan(v); setFilter(undefined) }} /></span>}
      <span className="ms-auto flex flex-wrap items-center gap-2">
        <span className="segmented" role="group" aria-label="Zobrazení">
          <button type="button" aria-pressed={layout === 'cards'} onClick={() => setLayout('cards')}><LayoutGrid className="size-4" aria-hidden />Karty</button>
          <button type="button" aria-pressed={layout === 'table'} onClick={() => setLayout('table')}><Table2 className="size-4" aria-hidden />Tabulka</button>
        </span>
      </span>
    </div>
    <div className="pi-offer-facets" data-offer-counts="">
      {groups.length > 1 && <button type="button" aria-pressed={!filter} onClick={() => setFilter(undefined)}>Všechny <b>{all.length}</b></button>}
      {groups.map(key => groups.length > 1 ?
        <button key={key} type="button" aria-pressed={key === filter} onClick={() => setFilter(filter === key ? undefined : key)}>
          {results[key].label} <b>{counts[key]}</b>
        </button> : <span key={key}><Status result={key} /> · {counts[key]} z {all.length}</span>)}
      {all.length > 4 && <label className="pi-offer-search"><Search size={16} aria-hidden />
        <input type="search" placeholder="Hledat produkt" aria-label="Hledat produkt" value={query} onChange={event => setQuery(event.target.value)} />
      </label>}
    </div>
    {!visible.length ? <div className="pi-commerce-empty"><p role="status">Výběru neodpovídá žádná nabídka.</p>
      <button type="button" className="ui-button ui-button-sm" onClick={() => {setQuery(''); setFilter(undefined)}}>Zobrazit všechny</button>
    </div> : layout === 'cards' ? <div className="offer-grid">
      {visible.map(({ product, index, result, bucket }) => {
        const [price] = current(bucket), [row] = bucket?.rows ?? []
        const compared = features(product.offers[0], product.card).compared
        const original = price && bucket?.role === 'Akční' && product.buckets.find(v => v.plan === bucket.plan && v.role === 'Běžná')
          ?.prices.find(p => p.visible !== false && p.struck && p.index === price.index)
        return <article key={index} className="offer-card" data-tariff="" {...(index === linked ? { 'data-item': item, tabIndex: -1 } : {})}>
          <header><h3>{product.card?.title || product.title}</h3></header>
          {product.card && offerLimits(product.card.coverage).map(text => <p className="text-xs" key={text}>{text}</p>)}
          {!bucket ? <p className="text-xs">Vybraná varianta není na kartě ani v JSON-LD doložena.</p> : <>
            <div className="pi-price-pair" key={chosen.plan + chosen.role}>
              <div><span>Na stránce</span><strong data-fallback={!price?.money || undefined}>{price?.text || 'Neuvedeno'}</strong></div>
              {result === 'match' ? <Equal size={18} aria-hidden /> : result === 'differs' ? <EqualNot size={18} aria-hidden /> : <span />}
              <div><span>JSON-LD</span><strong data-fallback={row?.value === undefined || undefined}>{row ? amountOf(row) : 'Neuvedeno'}</strong></div>
            </div>
            <div className="pi-offer-match"><Status result={result} />
              {original && <span>Původně <s>{original.text}</s></span>}
              {price?.struck && <span title="Ve zdroji je částka přeškrtnutá">Původní cena</span>}
            </div>
          </>}
          {compared.length > 0 && <dl className="pi-product-facts" aria-label="Parametry tarifu">
            {compared.slice(0, 4).map(({ value, label, feature, candidates, amount, differs }, i) => <div key={i} data-feature="">
              <dt>{label}</dt>
              <dd><b>{value || '—'}</b></dd>
              <dd data-fact={differs ? 'diff' : feature && candidates.size === 1 ? 'same' : 'absent'}>
                {!value ? 'Nelze ověřit' : !feature ? 'Neporovnává se' : differs ? 'Rozdíl · JSON-LD uvádí ' + amount :
                  candidates.size === 1 ? <><Check size={14}/> Shoda</> :
                  candidates.size ? 'Více hodnot v JSON-LD' : 'V JSON-LD chybí'}</dd>
            </div>)}
          </dl>}
          <div className="pi-price-validity"><CalendarDays size={15} aria-hidden /><PeriodSummary bucket={bucket} timing={timing} card={product.card}/></div>
          <footer className="mt-auto"><button type="button" className="ui-button ui-button-sm" onClick={event => {
            event.currentTarget.closest('[data-inspector-scroll]')?.scrollTo(0, 0)
            setOpen(index)
          }}>Detail produktu<ArrowRight className="size-4" aria-hidden /></button></footer>
        </article>
      })}
    </div> : <div className="pi-table-wrap"><table className="link-table" aria-label="Srovnávací tabulka nabídek">
      <thead><tr><th>Název nabídky</th><th className="w-28 text-right">Cena na stránce</th><th className="w-28 text-right">Cena v JSON-LD</th>
        <th className="w-36 ps-4">Platnost</th><th className="w-40">Výsledek porovnání</th><th className="w-24 text-right">Detail</th></tr></thead>
      <tbody>{visible.map(({ product, index, bucket }) => {
        const [price] = current(bucket), [row] = bucket?.rows ?? []
        return <tr key={index} data-tariff="">
          <td className="py-2.5 pe-3"><span className="block font-semibold">{product.card?.title || product.title}</span>
            <span className="block text-xs text-muted-foreground">{summary(product)}</span></td>
          <td className="text-right font-semibold">{price?.text || '—'}
            {price?.struck && <span className="block text-xs font-normal text-muted-foreground">Původní cena</span>}</td>
          <td className="text-right font-semibold">{row ? amountOf(row) : '—'}</td>
          <td className="ps-4 text-xs text-muted-foreground"><PeriodSummary bucket={bucket} timing={timing} card={product.card}/></td>
          <td><Status result={resultOf(bucket)} /></td>
          <td className="pe-2 text-right"><button type="button" className="ui-button ui-button-sm" onClick={event => {
            event.currentTarget.closest('[data-inspector-scroll]')?.scrollTo(0, 0)
            setOpen(index)
          }}>Detail<ArrowRight className="size-4" aria-hidden /></button></td>
        </tr>
      })}</tbody>
    </table></div>}
    <CardDiagnostics data={data} />
    <p className="text-xs text-muted-foreground">Shoda částek nepotvrzuje platnost nabídky ani správnost vůči obchodnímu ceníku. Varianty bez určeného balíčku nebo role se zobrazují u každé volby.</p>
  </div>
}

const tabs = { prices: 'Ceny a platnost', params: 'Parametry produktu', source: 'Zdrojová data' }

function OfferDetail({ product, timing, item, onBack, screenshots }: { product: Product; timing: Timing; item?: string; onBack: () => void; screenshots?: BridgePort }) {
  const [tab, setTab] = useState<keyof typeof tabs>('prices')
  const { card, offers, buckets } = product
  const results = buckets.map(resultOf)
  const [expanded, expand] = useState<number>()
  const issues = buckets.filter((b,i) => results[i] !== 'match' || b.rows.some(r => timing.conflicts.has(r) || timing.reviews.has(r)))
  const id = safe(scalar(offers[0]?.owner?.sku ?? offers[0]?.owner?.productID ?? offers[0]?.owner?.['@id']))
  const ended = buckets.filter(b => b.rows.some(r => timing.results.get(r)?.validity.state === 'ended' || timing.pricePeriods.get(r)?.validity.state === 'ended'))
  const notes = card?.priceNotes ?? []
  const cardText = card ? [card.title, card.subtitle, ...card.lines,
    ...card.prices.map(p => 'Cena · ' + [p.label, p.current || 'bez částky', p.old && 'původně ' + p.old].filter(Boolean).join(' · ') + (p.visible === false ? ' · skrytá' : '')),
    ...card.priceNotes.map(n => 'Poznámka · ' + n), ...card.features.map(f => f.label + ' · ' + (f.value || '—') + (f.source === 'html' ? ' (animovaný čítač, hodnota ze zdrojového HTML)' : ''))].filter(Boolean).join('\n') : ''
  const json = offers.map(r => r.evidence).filter((v, i, a) => v && a.indexOf(v) === i).join('\n\n')
  return <div className="space-y-4 text-sm" data-offer-detail="" {...(item ? { 'data-item': item, tabIndex: -1 } : {})}>
    <header className="flex flex-wrap items-center gap-3">
      <button type="button" className="ui-button ui-button-sm" onClick={onBack}><ArrowLeft className="size-4" aria-hidden />Zpět na přehled</button>
      <h3 className="text-lg font-semibold">{card?.title || product.title}</h3>
      {id && <span className="ms-auto font-mono text-xs text-muted-foreground">ID: {id}</span>}
    </header>
    <div role="tablist" aria-label="Detail produktu" className="tab-bar">
      {(Object.keys(tabs) as (keyof typeof tabs)[]).map(key => <button key={key} type="button" role="tab" aria-selected={tab === key}
        onClick={() => setTab(key)}>{tabs[key]}</button>)}
    </div>
    {tab === 'prices' && <div role="tabpanel" className="space-y-4">
      <div className="astra-callouts">
        {ended.map((bucket,i) => <div key={i}><CalendarDays size={18}/><span><b>{label(bucket.plan)} {bucket.role.toLocaleLowerCase('cs')}</b>
          <PeriodSummary bucket={bucket} timing={timing} card={card}/></span></div>)}
        {issues.filter(b => !ended.includes(b)).map((bucket,i) => <div key={'i'+i}><CircleHelp size={18}/><span>
          <b>{label(bucket.plan) || 'Neurčený balíček'} {bucket.role.toLocaleLowerCase('cs')}</b>
          {current(bucket).some(p => !p.money) ? '„' + current(bucket).find(p => !p.money)?.text + '“ bez částky nelze porovnat.' :
            results[buckets.indexOf(bucket)] === 'match' ? <PeriodSummary bucket={bucket} timing={timing} card={card}/> : <Status result={resultOf(bucket)}/>}</span></div>)}
      </div>
      <div className="pi-table-wrap"><table className="link-table astra-variants" aria-label="Varianty nabídky">
        <thead><tr><th>Varianta a důkazy</th><th>Web</th><th>JSON-LD</th><th>Částky</th><th>Platnost</th></tr></thead>
        {buckets.map((bucket, i) => {
          const [price] = current(bucket), [row] = bucket.rows
          return <tbody key={i}><tr data-variant={bucket.plan + '/' + bucket.role} data-selected={item?.startsWith('offer:' + bucket.plan + '/' + bucket.role + '/') || undefined}>
            <td><button className="astra-disclose" aria-expanded={expanded===i} onClick={() => expand(expanded===i ? undefined : i)}>
              <ArrowRight size={15}/><span>{label(bucket.plan) || 'Balíček neurčen'}<small>{bucket.role || 'Role neurčena'}</small></span></button></td>
            <td>{price?.text || 'Neuvedeno'}</td>
            <td>{row ? amountOf(row) : 'Neuvedeno'}</td>
            <td><Status result={results[i]} /></td>
            <td><PeriodSummary bucket={bucket} timing={timing} card={card}/></td>
          </tr>{expanded===i && <tr><td colSpan={5}>
            <div className="astra-proof">
              <div><h4>Karta na stránce</h4>
                {bucket.prices.length ? bucket.prices.map((v,j) => <p key={j}>{v.label} <b>{v.text}</b> {v.struck && '(původní cena)'} {v.visible === false && '(skrytá)'}</p>) : 'Bez doložené částky'}
                {notes.map((n,j) => <p key={j}>{n}</p>)}
              </div>
              <div><h4>Zdroj a přiřazení v JSON-LD</h4>
                {bucket.rows.length ? bucket.rows.map((r,j) => <section key={j}><Declared row={r}/>
                  <Declaration row={r} timing={timing} neutral notes={notes.filter(n => said(r,n))}/>
                </section>) : 'Chybí nabídka pro tuto variantu.'}
              </div>
            </div>
          </td></tr>}</tbody>
        })}
      </table></div>
    </div>}
    {tab === 'params' && <div role="tabpanel" className="space-y-3"><Properties row={offers[0]} card={card} neutral expanded /></div>}
    {tab === 'source' && <div role="tabpanel" className="grid gap-4 lg:grid-cols-2">
      {card && <CardShot id={card.id} title={card.title} port={screenshots} />}
      {card ? <CodeView title="Text karty produktu na stránce" code={cardText} copyLabel="text karty" />
        : <p className="text-xs text-muted-foreground">Karta na stránce k této nabídce nebyla nalezena.</p>}
      {json ? <CodeView title="JSON-LD nabídka (Offer)" code={json} copyLabel="JSON-LD" highlight />
        : <p className="text-xs text-muted-foreground">Odpovídající nabídka v JSON-LD chybí.</p>}
    </div>}
  </div>
}


/**
 * #94 I8 (approved by Iris 18. 12. 2026): the real card, as a screenshot of its element in the live tab, taken only on
 * request with the existing element screenshot (same grant, foreground tab and stop). Kept in this view only, never stored.
 * A card without its own element ID cannot be located reliably, so it offers no screenshot.
 */
function CardShot({ id, title, port }: { id: string; title: string; port?: BridgePort }) {
  const [shot, setShot] = useState<{ url: string; file: Blob; width: number; height: number }>()
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const operation = useRef<AbortController | null>(null)
  useEffect(() => () => operation.current?.abort(), [])
  useEffect(() => () => { if (shot) URL.revokeObjectURL(shot.url) }, [shot])
  const locatable = /^[A-Za-z][\w-]{0,199}$/.test(id)
  async function take() {
    if (!port || operation.current) return
    const controller = new AbortController()
    operation.current = controller
    setError('')
    setStatus('Otevírání karty na stránce…')
    try {
      const result = await takeScreenshot(port, 'element', '#' + CSS.escape(id), controller.signal, setStatus)
      setShot({ ...result, url: URL.createObjectURL(result.file) })
    } catch (failure) {
      setError(controller.signal.aborted ? 'Snímání bylo zrušeno.' : failure instanceof Error ? failure.message : 'Snímek karty se nepodařilo pořídit.')
    } finally {
      operation.current = null
      setStatus('')
    }
  }
  return <section className="space-y-2 lg:col-span-2" data-card-shot="">
    <header className="flex flex-wrap items-center gap-2">
      <h4 className="text-sm font-semibold">Karta na stránce</h4>
      {shot && <span className="text-xs text-muted-foreground">{shot.width} × {shot.height} px · jen v tomto zobrazení</span>}
      <span className="ms-auto flex gap-2">
        {status ? <button type="button" className="ui-button ui-button-sm" onClick={() => operation.current?.abort()}><Square className="size-4" aria-hidden />Zastavit</button>
          : <button type="button" className="ui-button ui-button-sm" disabled={!port || !locatable} onClick={() => void take()}>
            <Camera className="size-4" aria-hidden />{shot ? 'Pořídit znovu' : 'Snímek karty ze stránky'}</button>}
        {shot && !status && <button type="button" className="ui-button ui-button-sm" onClick={() => downloadImage(shot.file, 'karta-' + id + '.png')}>
          <Download className="size-4" aria-hidden />Stáhnout PNG</button>}
      </span>
    </header>
    {status && <p role="status" className="text-xs">{status}</p>}
    {error && <p role="alert" className="text-xs">{error}</p>}
    {shot ? <img src={shot.url} alt={'Karta ' + title + ' na stránce'} className="card-shot" width={shot.width} height={shot.height} />
      : !status && <p className="text-xs text-muted-foreground">{!locatable ? 'Karta nemá vlastní ID prvku, snímek ji nemůže spolehlivě najít.'
        : !port ? 'Snímek karty je dostupný v nativním AXO u aktuální analýzy otevřené karty.'
        : 'Snímek pořídí AXO z otevřené karty prohlížeče (karta se přepne do popředí). Neukládá se.'}</p>}
  </section>
}

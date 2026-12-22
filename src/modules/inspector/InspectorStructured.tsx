import { covered } from '../../core/collector/coverage'
import { useMemo, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Boxes, Braces, ChevronRight, CircleHelp, FileCode2, ListOrdered, Network, Search, ShoppingBag } from 'lucide-react'
import type { PageMetadata } from '../../core/bridge/bridge'
import type { Schema } from '../preflight/schema'
import type { Timing } from '../preflight/Offers'
import { analyzeGraph, cleanText, plain, worst, type Check, type OtherEntity, type ProductView, type Status } from '../../tools/seo/structuredDataAnalysis'
import { CodeView } from './CodeView'
import './commerce.css'
import { useSectionSummary } from './summary'

type Data = Pick<PageMetadata, 'structured' | 'offerCards' | 'url' | 'diagnostics'>
type Entity = Record<string, unknown>
type Entry = { type: string; name: string; content: string; source: string; products?: ProductView[]; other?: OtherEntity; description?: string }

const checkText: Record<Status, string> = { match: 'Shoda', mismatch: 'Nesoulad', warning: 'Varování', review: 'K ověření', unknown: 'Neověřeno' }
const statusText: Record<Status, string> = { match: 'Shoda s webem', mismatch: 'Nesoulad', warning: 'Varování', review: 'K ověření', unknown: 'Neověřeno' }
const availability: Record<string, string> = { InStock: 'Dostupné', OutOfStock: 'Nedostupné', PreOrder: 'Předobjednávka', PreSale: 'Předprodej',
  LimitedAvailability: 'Omezená dostupnost', OnlineOnly: 'Jen online', InStoreOnly: 'Jen na prodejně', SoldOut: 'Vyprodáno', Discontinued: 'Ukončeno', BackOrder: 'Na objednávku' }
const fallback: Record<string, string> = { BreadcrumbList: 'Drobečková navigace', FAQPage: 'Často kladené otázky', WebPage: 'Webová stránka', WebSite: 'Web' }
const czech = (n: number, one: string, few: string, many: string) => `${n} ${n === 1 ? one : n > 1 && n < 5 ? few : many}`
const list = (value: unknown) => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]) as Entity[]
const pretty = (source: string) => { try { return JSON.stringify(JSON.parse(source), null, 2) } catch { return source } }
const productChecks = (p: ProductView) => [...p.checks, ...p.offers.flatMap(o => o.checks), ...p.properties.flatMap(x => x.checks)]
const problem = (status: Status) => status === 'mismatch' || status === 'warning' || status === 'review'
/** Every comparison of one product with its card, each labelled by the offer or property it belongs to. */
const labelledChecks = (p: ProductView): Check[] => [...p.checks,
  ...p.offers.flatMap(({ name, checks }) => checks.map(check => ({ ...check, label: `${check.label} – ${name}` }))),
  ...p.properties.flatMap(({ name, checks }) => checks.map(check => ({ ...check, label: `${check.label} – ${name}` })))]

const palette: Record<Status, string> = {
  match: 'var(--primary)', mismatch: 'var(--destructive)', warning: 'var(--warning-mark)',
  review: 'var(--axo-violet)', unknown: 'var(--subtle-foreground)',
}
const statuses = Object.keys(palette) as Status[]
type Scope = Status | 'problems'
function matches(product: ProductView, scope?: Scope) {
  return !scope || productChecks(product).some(c => scope === 'problems' ? problem(c.status) : c.status === scope)
}

function CheckRing({ counts }: { counts: Record<Status, number> }) {
  const total = Object.values(counts).reduce((a,b) => a + b, 0)
  let start = 0
  return <div className="pi-check-ring">
    <svg viewBox="0 0 100 100" aria-hidden>
      <circle cx="50" cy="50" r="44" stroke="var(--muted)" />
      {statuses.map(key => {
        if (!counts[key]) return null
        const part = counts[key] * 100 / total
        const offset = -start
        start += part
        return <circle key={key} cx="50" cy="50" r="44" stroke={palette[key]} pathLength={100}
          strokeDasharray={part + ' 100'} strokeDashoffset={offset} />
      })}
    </svg>
    <div><strong>{total}</strong>{total === 1 ? 'kontrola' : total > 1 && total < 5 ? 'kontroly' : 'kontrol'}</div>
  </div>
}

function contentOf(other: OtherEntity) {
  const e = other.entity
  if (other.type === 'FAQPage') return czech(list(e.mainEntity).length, 'otázka', 'otázky', 'otázek')
  if (other.type === 'HowTo') return czech(list(e.step).length, 'krok', 'kroky', 'kroků')
  if (other.type === 'BreadcrumbList') return czech(list(e.itemListElement).length, 'položka cesty', 'položky cesty', 'položek cesty')
  const legal = plain(e.legalName) || plain(e.url)
  return legal || czech(Object.keys(e).filter(k => !k.startsWith('@')).length, 'vlastnost', 'vlastnosti', 'vlastností')
}

/**
 * #94 I9 Basic UI: the JSON-LD entities of the page as a list; each opens a readable detail by its type (product
 * hierarchy, questions, steps, path, organisation data) and the JSON-LD itself with line numbers, zoom and copy.
 * Product facts keep their comparison with the cards on the page; prices are compared in Ceny a nabídky.
 */
export function InspectorStructured({ data, graph, timing, stored, onOffers }: { data: Data; graph: Schema; timing: Timing; stored: boolean; onOffers: () => void }) {
  const report = useMemo(() => analyzeGraph(data.structured, data.offerCards, data.url, graph, timing), [data.structured, data.offerCards, data.url, graph, timing])
  const entries = useMemo(() => {
    const grouped = new Set<ProductView>()
    const result: Entry[] = report.groups.map(group => {
      const products = report.products.filter(p => p.group === group.name)
      products.forEach(p => grouped.add(p))
      return { type: group.type, name: group.name, description: group.description, source: group.source, products,
        content: czech(products.length || group.variants, 'produkt', 'produkty', 'produktů') + ' · ' + czech(products.reduce((n, p) => n + p.offers.length, 0), 'nabídka', 'nabídky', 'nabídek') }
    })
    for (const product of report.products) if (!grouped.has(product)) result.push({ type: product.type, name: product.name, source: product.source,
      description: product.description, products: [product], content: czech(product.offers.length, 'nabídka', 'nabídky', 'nabídek') })
    for (const other of report.others) result.push({ type: other.type, name: other.name || fallback[other.type] || '', source: other.source, other, content: contentOf(other) })
    return result
  }, [report])
  const [open, setOpen] = useState<number>()
  const [openingProduct, setOpeningProduct] = useState<number>()
  const [scope, setScope] = useState<Scope>()
  const [query, setQuery] = useState('')
  const needle = query.trim().toLocaleLowerCase('cs')
  const visible = entries.map((entry, index) => {
    const titleMatch = !needle || [entry.type, entry.name].some(name => name.toLocaleLowerCase('cs').includes(needle))
    const products = entry.products?.flatMap((product, productIndex) =>
      matches(product, scope) && (titleMatch || product.name.toLocaleLowerCase('cs').includes(needle)) ? [{ product, productIndex }] : [])
    return { entry, index, products, show: (!scope && titleMatch) || !!products?.length }
  }).filter(row => row.show)
  const unmatched = report.unmatchedCards.filter(c => (!scope || scope === 'warning' || scope === 'problems') &&
    (!needle || c.title.toLocaleLowerCase('cs').includes(needle)))
  const expired = report.products.flatMap(productChecks).filter(c => c.expired).length
  const problems = report.counts.mismatch + report.counts.warning + report.counts.review
  useSectionSummary(data.structured.length ? `${czech(data.structured.length, 'blok', 'bloky', 'bloků')} JSON-LD · ${czech(entries.length, 'entita', 'entity', 'entit')}` : '')
  if (!data.structured.length) return <div className="pi-commerce-empty"><FileCode2 size={26} aria-hidden />
    <p>{data.diagnostics?.invalidJson ? 'Neplatné bloky JSON-LD · ' + data.diagnostics.invalidJson : 'Snímek neobsahuje žádná strukturovaná data JSON-LD.'}</p>
  </div>
  if (open !== undefined && entries[open]) return <EntityDetail entry={entries[open]} initialProduct={openingProduct}
    onBack={() => {setOpen(undefined); setOpeningProduct(undefined)}} onOffers={onOffers} />
  return <div className="space-y-3 text-sm" data-structured="">
    {stored && data.offerCards?.length === 0 && <p className="text-xs text-muted-foreground">Produktové karty v uloženém sběru · 0</p>}
    {!report.cardsAvailable && <p className="text-xs text-muted-foreground">{stored
      ? 'Uložená evidence neobsahuje obsah produktových karet. Porovnání s kartami je dostupné při aktuální analýze.'
      : 'Viditelný obsah karet není k dispozici. Porovnání s webem vyžaduje AXO Data Bridge 0.4.8 nebo novější.'}</p>}
    {data.diagnostics?.invalidJson ? <p className="text-xs">Neplatné bloky JSON-LD · {data.diagnostics.invalidJson}</p> : null}
    {(report.products.length > 0 || report.unmatchedCards.length > 0) && <div aria-label="Souhrn kontroly" className="pi-check-summary">
      <CheckRing counts={report.counts} />
      <div>
        <h3>Porovnání s webem</h3>
        <p>{czech(report.products.length, 'produkt', 'produkty', 'produktů')}</p>
        {expired > 0 && <p>Z varování po platnosti · {expired}</p>}
      </div>
      <div className="pi-check-filters" role="group" aria-label="Filtrovat entity podle výsledku">
        {statuses.map(status => <button key={status} type="button" aria-pressed={scope === status} disabled={!report.counts[status] && scope !== status}
          onClick={() => setScope(scope === status ? undefined : status)}>
          <span><i style={{ backgroundColor: palette[status] }} />{checkText[status]}</span>
          <b data-count={status}>{report.counts[status]}</b>
        </button>)}
      </div>
    </div>}
    <div className="pi-entity-tools">
      <h3>Entity <span>{visible.length}{visible.length !== entries.length ? ' / ' + entries.length : ''}</span></h3>
      {(entries.length > 4 || report.products.length > 4) && <label className="pi-offer-search"><Search size={16} aria-hidden />
        <input type="search" placeholder="Hledat název nebo typ" aria-label="Hledat název nebo typ" value={query} onChange={event => setQuery(event.target.value)} />
      </label>}
      {(report.products.length > 0 || problems > 0) && <button type="button"
        className={'ui-button ui-button-sm' + (scope === 'problems' ? ' ui-button-primary' : '')} aria-pressed={scope === 'problems'}
        onClick={() => setScope(scope === 'problems' ? undefined : 'problems')}>Jen problémy ({problems})</button>}
    </div>
    {!visible.length && !unmatched.length && <div className="pi-commerce-empty">
      <p role="status">{scope || needle ? 'Výběru neodpovídá žádná entita.' : 'V JSON-LD nejsou rozpoznané entity.'}</p>
      {(scope || needle) && <button className="ui-button ui-button-sm" type="button" onClick={() => {setScope(undefined); setQuery('')}}>Zrušit filtr</button>}
    </div>}
    {!!visible.length && <div className="pi-table-wrap"><table className="link-table" aria-label="Entity strukturovaných dat">
      <thead><tr><th>Typ</th><th>Název</th><th>Obsah</th><th className="text-right">Detail</th></tr></thead>
      <tbody>{visible.map(({ entry, index, products }) => {
        const Icon = entry.type === 'ProductGroup' ? Boxes : entry.products ? ShoppingBag :
          entry.type === 'FAQPage' ? CircleHelp : entry.type === 'BreadcrumbList' || entry.type === 'HowTo' ? ListOrdered : Braces
        return <tr key={index} data-entity={entry.type}>
          <td><span className="pi-schema-type"><Icon size={17} aria-hidden />{entry.type}</span></td>
          <td className="font-semibold">{entry.name || 'Bez názvu'}</td>
          <td className="text-muted-foreground">{entry.content}</td>
          <td className="text-right"><button type="button" className="ui-button ui-button-sm" onClick={event => {
            event.currentTarget.closest('[data-inspector-scroll]')?.scrollTo(0, 0)
            setOpeningProduct(products?.[0]?.productIndex)
            setOpen(index)
          }}
            aria-label={'Detail ' + entry.type + ' ' + (entry.name || '')}>Detail<ArrowRight className="size-4" aria-hidden /></button></td>
        </tr>
      })}</tbody>
    </table></div>}
    {visible.length === 1 && (visible[0].entry.products?.length ?? 0) > 1 &&
      <div className="pi-group-summary">
        <h3>Kontroly podle produktů</h3>
        {visible[0].products?.map(({ product, productIndex }) => {
          const checks = productChecks(product)
          const counts = statuses.map(key => ({ key, count: checks.filter(c => c.status === key).length }))
          const summary = counts.filter(c => c.count).map(({key,count}) => checkText[key] + ' · ' + count).join(', ')
          return <button key={productIndex} type="button" onClick={event => {
            event.currentTarget.closest('[data-inspector-scroll]')?.scrollTo(0, 0)
            setOpeningProduct(productIndex)
            setOpen(visible[0].index)
          }}>
            <span>{product.name || 'Produkt bez názvu'}</span>
            <span className="pi-check-track" title={summary}>
              <span className="sr-only">{summary}</span>
              {counts.map(({key,count}) => count > 0 && <i key={key} style={{backgroundColor: palette[key], flexGrow: count}} />)}
            </span>
            <span>{checks.length ? czech(checks.length, 'kontrola', 'kontroly', 'kontrol') : 'Neověřeno'}</span>
            <ChevronRight size={16} aria-hidden />
          </button>
        })}
      </div>}
    {unmatched.length > 0 && <p className="text-xs">{covered(data.diagnostics,'structured') && !data.diagnostics?.invalidJson
      ? 'Karty na webu bez strukturovaných dat' : 'Karty bez doložené vazby na strukturovaná data'} · {unmatched.map(c => c.title || 'Bez názvu').join(' · ')}</p>}
    {(report.products.length > 0 || !!data.offerCards?.length) && <button type="button" className="pi-prices-link" onClick={onOffers}>Porovnat ceny a nabídky <ArrowRight size={15} aria-hidden /></button>}
  </div>
}

function EntityDetail({ entry, initialProduct, onBack, onOffers }: { entry: Entry; initialProduct?: number; onBack: () => void; onOffers: () => void }) {
  const [tab, setTab] = useState<'readable' | 'json'>('readable')
  return <div className="space-y-4 text-sm" data-entity-detail={entry.type}>
    <header className="flex flex-wrap items-center gap-3">
      <button type="button" className="ui-button ui-button-sm" onClick={onBack}><ArrowLeft className="size-4" aria-hidden />Zpět na přehled</button>
      <h3 className="text-lg font-semibold">{entry.name || 'Bez názvu'}</h3><span className="type-badge font-mono">{entry.type}</span>
      {entry.products && <button type="button" className="ui-button ui-button-sm ms-auto" onClick={onOffers}>Ceny a nabídky<ArrowRight className="size-4" aria-hidden /></button>}
    </header>
    <div role="tablist" aria-label="Zobrazení entity" className="tab-bar">
      <button type="button" role="tab" aria-selected={tab === 'readable'} onClick={() => setTab('readable')}>Čitelné zobrazení</button>
      <button type="button" role="tab" aria-selected={tab === 'json'} onClick={() => setTab('json')}>JSON-LD</button>
    </div>
    {tab === 'json' ? <CodeView title={'JSON-LD · ' + entry.type} code={pretty(entry.source)} copyLabel="JSON-LD" highlight />
      : entry.products ? <Products entry={entry} initialProduct={initialProduct} /> : entry.other ? <Readable other={entry.other} /> : null}
  </div>
}

function Facts({ rows }: { rows: [string, ReactNode, string?][] }) {
  return <dl className="image-facts">{rows.filter(([, value]) => value !== '' && value !== undefined && value !== null).map(([label, value, note], i) =>
    <div key={i} className="image-fact"><dt>{label}</dt><dd>{value}{note && <span className="block text-xs text-muted-foreground">{note}</span>}</dd></div>)}</dl>
}
const checkNote = (checks: Check[]) => checks.length ? statusText[worst(checks)] + (checks.find(c => c.note)?.note ? ' · ' + checks.find(c => c.note)!.note : '') : undefined

/** #94 I9: the compact list names a channel count only when a product property states one; the description stays in the detail. */
function channels(product: { properties: { name?: string; value: string }[] }) {
  for (const p of product.properties) {
    const n = /kanál/i.test(p.name ?? '') && p.value.match(/(\d+)\s*(?:televizních\s+|TV\s+)?kanál/i)
    if (n) return czech(Number(n[1]), 'kanál', 'kanály', 'kanálů')
  }
  return ''
}

function Products({ entry, initialProduct }: { entry: Entry; initialProduct?: number }) {
  const products = entry.products!
  const [selected, setSelected] = useState(initialProduct ?? 0)
  const product = products[selected]
  const single = products.length === 1 && !entry.description
  return <div className={single ? '' : 'structured-split'}>
    {!single && <nav aria-label="Produkty ve skupině" className="space-y-1">
      <p className="flex items-center gap-2 text-xs text-muted-foreground"><Network className="size-3.5" aria-hidden />Produkty ve skupině ({products.length})</p>
      <ol className="structured-tree">{products.map((p, i) => <li key={i}>
        <button type="button" aria-current={i === selected || undefined} onClick={() => setSelected(i)} className="structured-node">
          <span className="min-w-0 flex-1"><span className="block font-semibold [overflow-wrap:anywhere]">{p.name || 'Produkt bez názvu'}</span>
            <span className="block truncate text-xs text-muted-foreground">{[czech(p.offers.length, 'nabídka', 'nabídky', 'nabídek'), channels(p)].filter(Boolean).join(' · ')}</span>
            <span className="block text-xs">{statusText[worst(productChecks(p))]}</span></span>
          {i === selected && <ChevronRight className="size-4 shrink-0" aria-hidden />}
        </button></li>)}</ol>
    </nav>}
    {product && <div className="min-w-0 space-y-4">
      <ProductChecks checks={labelledChecks(product)} />
      <section className="space-y-1"><h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Vlastnosti produktu</h4>
        <Facts rows={[['Název (name)', <b>{product.name || 'Neuvedeno'}</b>, checkNote(product.checks)], ['Typ', <span className="font-mono">{product.type}</span>],
          ['Popis (description)', product.description], ...product.properties.map(p => [p.name || 'Bez názvu', p.value, checkNote(p.checks)] as [string, ReactNode, string?])]} />
      </section>
      <section className="space-y-1"><h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Přiřazené nabídky ({product.offers.length})</h4>
        <ul className="divide-y divide-border border-y border-border">{product.offers.map((offer, i) => <li key={i} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
          <span className="min-w-0 flex-1"><span className="block font-semibold">{offer.tags.join(' · ') || offer.name || 'Nabídka'}</span>
            <span className="block text-xs text-muted-foreground">{offer.name}</span></span>
          <b className="tabular-nums">{/^[\d\s.,]+$/.test(offer.price) ? offer.price + (offer.currency && offer.currency !== 'CZK' ? ' ' + offer.currency : ' Kč') : offer.price}</b>
          <span className="w-28 text-xs">{offer.validThrough ? 'Do ' + offer.validThrough : 'Platnost neuvedena'}</span>
          <span className="w-32 text-xs">{availability[offer.availability] ?? (offer.availability || 'Dostupnost neuvedena')}</span>
          <span className="w-32 text-xs text-muted-foreground">{offer.checks.some(c => c.expired) ? 'Po platnosti' : statusText[worst(offer.checks)]}</span>
        </li>)}</ul>
      </section>
      {entry.description && products.length > 1 && <p className="text-xs text-muted-foreground">Skupina · {entry.description}</p>}
    </div>}
  </div>
}

/** Problems stay in view with both values side by side; every comparison is one click away (parity with v0.6.8). */
function ProductChecks({ checks }: { checks: Check[] }) {
  if (!checks.length) return null
  const shown = checks.filter(c => problem(c.status))
  const unknown = checks.filter(c => c.status === 'unknown').length
  return <section className="space-y-2"><h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Porovnání s kartou na webu</h4>
    {shown.length ? <ul className="space-y-1 text-xs">{shown.map((check, i) => <li key={i} data-check={check.status} className="[overflow-wrap:anywhere]">
      <span className="status-chip me-2">{checkText[check.status]}</span>
      <b className="font-medium">{check.label}:</b>{' '}
      {check.web !== undefined && <>web <b className="font-medium">{check.web}</b> · </>}
      {check.data !== undefined && <>data <b className="font-medium">{check.data}</b></>}
      {check.note && <span className="text-muted-foreground"> – {check.note}</span>}</li>)}</ul>
      : <p className="text-xs text-muted-foreground">{unknown ? 'Neověřené údaje · ' + unknown : 'Porovnané údaje se shodují.'}</p>}
    <details className="text-xs"><summary className="cursor-pointer font-medium">Všechny kontroly ({checks.length})</summary>
      <table className="link-table mt-2"><thead><tr><th>Atribut</th><th>Web</th><th>Strukturovaná data</th><th>Výsledek</th></tr></thead>
        <tbody>{checks.map((check, i) => <tr key={i} data-check={check.status}><td className="py-1.5 pe-3">{check.label}</td>
          <td className="pe-3 [overflow-wrap:anywhere]">{check.web ?? '–'}</td><td className="pe-3 [overflow-wrap:anywhere]">{check.data ?? '–'}</td>
          <td className="text-muted-foreground">{check.note ?? checkText[check.status]}</td></tr>)}</tbody></table></details>
  </section>
}

function Readable({ other }: { other: OtherEntity }) {
  const e = other.entity
  if (other.type === 'FAQPage') return <ol className="space-y-2">{list(e.mainEntity).map((q, i) => <li key={i}>
    <details className="faq-item"><summary><span className="font-mono text-xs text-muted-foreground">{i + 1}.</span> {cleanText(plain(q.name))}</summary>
      <p className="mt-2 text-muted-foreground">{cleanText(plain(list(q.acceptedAnswer)[0]?.text))}</p></details></li>)}</ol>
  if (other.type === 'HowTo') return <div className="space-y-3">
    {plain(e.description) && <p className="text-muted-foreground">{cleanText(plain(e.description))}</p>}
    <ol className="space-y-2">{list(e.step).map((step, i) => <li key={i} className="flex gap-3">
      <span className="grid size-7 flex-none place-items-center rounded-full border border-border font-mono text-xs">{i + 1}</span>
      <span><b className="block">{cleanText(plain(step.name)) || 'Krok ' + (i + 1)}</b><span className="text-muted-foreground">{cleanText(plain(step.text))}</span></span></li>)}</ol>
  </div>
  if (other.type === 'BreadcrumbList') return <ol className="flex flex-wrap items-center gap-2" aria-label="Drobečková navigace">
    {list(e.itemListElement).map((item, i, all) => <li key={i} className="flex items-center gap-2">
      <span className="rounded border border-border px-2 py-1"><b className="block">{cleanText(plain(item.name ?? list(item.item)[0]?.name))}</b>
        <span className="block font-mono text-xs text-muted-foreground [overflow-wrap:anywhere]">{plain(typeof item.item === 'object' ? (item.item as Entity)['@id'] : item.item)}</span></span>
      {i < all.length - 1 && <ChevronRight className="size-4 text-muted-foreground" aria-hidden />}</li>)}</ol>
  return <Facts rows={Object.entries(e).filter(([k]) => !k.startsWith('@') || k === '@id').map(([k, v]) => [k, value(v)])} />
}

function value(v: unknown, depth = 0): ReactNode {
  if (Array.isArray(v)) return v.every(i => typeof i !== 'object') ? v.map(plain).join(', ') : <ol className="space-y-1">{v.map((i, n) => <li key={n}>{value(i, depth + 1)}</li>)}</ol>
  if (v && typeof v === 'object') return depth > 2 ? plain(v) : <dl className="grid grid-cols-[auto_1fr] gap-x-3 text-xs">{Object.entries(v as Entity)
    .filter(([k]) => !k.startsWith('@') || k === '@id').map(([k, x]) => <div key={k} className="contents"><dt className="text-muted-foreground">{k}</dt><dd className="[overflow-wrap:anywhere]">{value(x, depth + 1)}</dd></div>)}</dl>
  return typeof v === 'string' ? cleanText(v) : String(v)
}

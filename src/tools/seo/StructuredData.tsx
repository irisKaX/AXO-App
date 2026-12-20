import { useMemo, useState, type ReactNode } from 'react'
import { priceCoverage } from '../../modules/preflight/prices'
import type { OfferCard, PageMetadata } from '../../core/bridge/bridge'
import {
  analyze, cleanText, plain, worst, type Check, type OfferView, type OtherEntity, type ProductView, type PropertyView, type Status,
} from './structuredDataAnalysis'

const statusText: Record<Status, string> = { match: 'Shoda', mismatch: 'Nesoulad', warning: 'Varování', review: 'K ověření', unknown: 'Neověřeno' }
const statusColor: Record<Status, string> = {
  match: 'bg-success', mismatch: 'bg-destructive', warning: 'bg-warning', review: 'bg-warning', unknown: 'bg-input',
}
const problem = (status: Status) => status === 'mismatch' || status === 'warning' || status === 'review'
const box = 'rounded-lg border border-border bg-card'
const action = 'ui-button ui-button-sm'
const summaryClass = 'flex cursor-pointer items-center gap-2 font-medium'

function Dot({ status }: { status: Status }) {
  return <span className={`inline-block size-2.5 shrink-0 rounded-full ${statusColor[status]}`} title={statusText[status]}
    role="img" aria-label={statusText[status]} data-status={status} />
}

function CopyJson({ source }: { source: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <details className="text-sm">
      <summary className="cursor-pointer font-medium">Původní JSON-LD</summary>
      <div className="mt-2 space-y-2">
        <button type="button" className={action} onClick={() => {
          void navigator.clipboard.writeText(source).then(() => {
            setCopied(true)
            window.setTimeout(() => setCopied(false), 1500)
          })
        }}>{copied ? 'Zkopírováno' : 'Kopírovat JSON-LD'}</button>
        <pre className="max-h-80 overflow-auto rounded bg-muted p-3 text-xs">{source}</pre>
      </div>
    </details>
  )
}

function CheckRow({ check }: { check: Check }) {
  return (
    <tr className="border-t border-border align-top">
      <td className="py-1.5 pr-3"><span className="flex items-center gap-2"><Dot status={check.status} />{check.label}</span></td>
      <td className="py-1.5 pr-3 [overflow-wrap:anywhere]">{check.web ?? '–'}</td>
      <td className="py-1.5 pr-3 [overflow-wrap:anywhere]">{check.data ?? '–'}</td>
      <td className="py-1.5 text-muted-foreground">{check.note ?? statusText[check.status]}</td>
    </tr>
  )
}

function CheckTable({ checks }: { checks: Check[] }) {
  if (!checks.length) return <p className="text-sm text-muted-foreground">Žádné kontroly.</p>
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[36rem] text-left text-sm">
        <thead className="text-xs text-muted-foreground">
          <tr><th className="py-1 pr-3 font-medium">Atribut</th><th className="py-1 pr-3 font-medium">Web</th>
            <th className="py-1 pr-3 font-medium">Strukturovaná data</th><th className="py-1 font-medium">Výsledek</th></tr>
        </thead>
        <tbody>{checks.map((check, index) => <CheckRow key={index} check={check} />)}</tbody>
      </table>
    </div>
  )
}

/** Problems stay visible on the card with both values side by side. */
function Problems({ checks }: { checks: Check[] }) {
  const shown = checks.filter(({ status }) => problem(status))
  if (!shown.length) return null
  return (
    <ul className="space-y-1 text-xs">
      {shown.map((check, index) => (
        <li key={index} className="flex gap-2">
          <Dot status={check.status} />
          <span className="min-w-0 [overflow-wrap:anywhere]">
            <b className="font-medium">{check.label}:</b>{' '}
            {check.web !== undefined && <>web <b className="font-medium">{check.web}</b> · </>}
            {check.data !== undefined && <>data <b className="font-medium">{check.data}</b></>}
            {check.note && <span className="text-muted-foreground"> – {check.note}</span>}
          </span>
        </li>
      ))}
    </ul>
  )
}

function WebCard({ card }: { card?: OfferCard }) {
  if (!card) return <p className="text-sm text-muted-foreground">Odpovídající karta na webu nebyla nalezena.</p>
  return (
    <div className="space-y-2 text-sm">
      <p className="font-medium">{card.title || 'Bez názvu'}</p>
      {card.subtitle && <p className="text-muted-foreground">{card.subtitle}</p>}
      {card.prices.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {card.prices.map((price, index) => (
            <li key={index} className="rounded border border-border px-2 py-1">
              {price.old && <s className="mr-1.5 text-muted-foreground">{price.old}</s>}
              <b className="font-semibold">{price.current}</b>
              {price.label && <span className="ml-1.5 text-xs text-muted-foreground">{price.label}</span>}
            </li>
          ))}
        </ul>
      )}
      {card.priceNotes.map((note, index) => <p key={index} className="text-xs text-muted-foreground">{note}</p>)}
      {card.features.length > 0 && (
        <ul className="text-xs text-muted-foreground">
          {card.features.map((feature, index) => (
            <li key={index}><b className="font-semibold">{feature.value || '?'}</b> {feature.label}
              {feature.source === 'html' && <span className="text-muted-foreground"> (animovaný čítač, hodnota ze zdrojového HTML)</span>}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

function OfferTile({ offer, onlyProblems }: { offer: OfferView; onlyProblems: boolean }) {
  const status = worst(offer.checks)
  return (
    <li className={`${box} space-y-2 p-3`} data-offer={status}>
      <div className="flex items-start gap-2">
        <Dot status={status} />
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold">{offer.price}{offer.currency && offer.currency !== 'CZK' ? ` ${offer.currency}` : ''}</p>
          <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{offer.name || 'Nabídka bez názvu'}</p>
        </div>
      </div>
      <ul className="flex flex-wrap gap-1 text-xs">
        {offer.tags.map((tag) => <li key={tag} className="rounded bg-muted px-1.5 py-0.5">{tag}</li>)}
      </ul>
      <dl className="grid grid-cols-[auto_1fr] gap-x-2 text-xs text-muted-foreground">
        {offer.validThrough && <><dt>Platnost</dt><dd>{offer.validThrough}</dd></>}
        {offer.availability && <><dt>Dostupnost</dt><dd>{offer.availability}</dd></>}
      </dl>
      <Problems checks={offer.checks} />
      {!onlyProblems && (
        <details className="text-xs">
          <summary className="cursor-pointer">Všechny atributy nabídky ({offer.checks.length} kontrol)</summary>
          <div className="mt-2"><CheckTable checks={offer.checks} /></div>
        </details>
      )}
    </li>
  )
}

function Properties({ properties, onlyProblems }: { properties: PropertyView[]; onlyProblems: boolean }) {
  const shown = onlyProblems ? properties.filter(({ checks }) => checks.some(({ status }) => problem(status))) : properties
  if (!shown.length) return null
  return (
    <details open={onlyProblems} className="text-sm">
      <summary className="cursor-pointer font-medium">Vlastnosti (additionalProperty) ({shown.length})</summary>
      <dl className="mt-2 divide-y divide-border">
        {shown.map((property, index) => (
          <div key={index} className="grid gap-1 py-1.5 sm:grid-cols-[minmax(8rem,14rem)_1fr]">
            <dt className="flex items-start gap-2 font-medium"><Dot status={worst(property.checks)} />{property.name || 'Bez názvu'}</dt>
            <dd className="space-y-1 [overflow-wrap:anywhere]">
              <p>{property.value}</p>
              <Problems checks={property.checks} />
              {!onlyProblems && property.checks.filter(({ status }) => !problem(status)).map((check, item) => (
                <p key={item} className="text-xs text-muted-foreground">{check.label}: {check.status === 'match'
                  ? `shoda s webem (${check.web})` : check.note}</p>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </details>
  )
}

function ProductCard({ product, onlyProblems }: { product: ProductView; onlyProblems: boolean }) {
  const all = [...product.checks, ...product.offers.flatMap(({ checks }) => checks), ...product.properties.flatMap(({ checks }) => checks)]
  const status = worst(all)
  const count = (value: Status) => all.filter((check) => check.status === value).length
  const offers = onlyProblems ? product.offers.filter(({ checks }) => checks.some(({ status }) => problem(status))) : product.offers

  return (
    <article className={`${box} min-w-0 space-y-4 p-4`} aria-label={product.name}>
      <header className="space-y-1">
        <h2 className="flex items-center gap-2 text-base font-semibold"><Dot status={status} />{product.name || 'Produkt bez názvu'}</h2>
        <p className="text-xs text-muted-foreground">
          {product.type}{product.group && ` · ${product.group}`} · {count('match')} shod · {count('mismatch')} nesouladů · {count('warning')} varování · {count('review')} k ověření
        </p>
      </header>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="min-w-0 space-y-1">
          <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Na webu</h3>
          <WebCard card={product.card} />
        </div>
        <div className="min-w-0 space-y-2 text-sm">
          <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Strukturovaná data</h3>
          <p className="font-medium">{product.name}</p>
          {product.description && <p className="text-muted-foreground">{product.description}</p>}
          <p className="text-xs text-muted-foreground">{product.offers.length} nabídek · {product.properties.length} vlastností</p>
        </div>
      </div>
      <Problems checks={product.checks} />
      {offers.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-medium">Nabídky (offers)</h3>
          <ul className="grid items-start gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {offers.map((offer, index) => <OfferTile key={index} offer={offer} onlyProblems={onlyProblems} />)}
          </ul>
        </div>
      )}
      <Properties properties={product.properties} onlyProblems={onlyProblems} />
      {!onlyProblems && (
        <details className="text-sm">
          <summary className="cursor-pointer font-medium">Detailní porovnání ({all.length} kontrol)</summary>
          <div className="mt-2">
            <CheckTable checks={[...product.checks, ...product.offers.flatMap(({ name, checks }) =>
              checks.map((check) => ({ ...check, label: `${check.label} – ${name}` }))),
            ...product.properties.flatMap(({ name, checks }) => checks.map((check) => ({ ...check, label: `${check.label} – ${name}` })))]} />
          </div>
        </details>
      )}
      <CopyJson source={product.source} />
    </article>
  )
}

function Fields({ entity, depth = 0 }: { entity: Record<string, unknown>; depth?: number }) {
  const entries = Object.entries(entity).filter(([key]) => !key.startsWith('@') || key === '@id')
  return (
    <dl className="grid gap-x-3 gap-y-1 text-sm sm:grid-cols-[minmax(6rem,12rem)_1fr]">
      {entries.map(([key, value]) => (
        <div key={key} className="contents">
          <dt className="font-medium text-muted-foreground">{key}</dt>
          <dd className="min-w-0 [overflow-wrap:anywhere]">{render(value, depth)}</dd>
        </div>
      ))}
    </dl>
  )
}

function render(value: unknown, depth: number): ReactNode {
  if (Array.isArray(value)) {
    if (value.every((item) => typeof item !== 'object')) return value.map(plain).join(', ')
    return <ol className="list-decimal space-y-2 pl-5">{value.map((item, index) => <li key={index}>{render(item, depth + 1)}</li>)}</ol>
  }
  if (typeof value === 'object' && value !== null) {
    return depth > 3 ? plain(value) : <Fields entity={value as Record<string, unknown>} depth={depth + 1} />
  }
  return typeof value === 'string' ? cleanText(value) : String(value)
}

function OtherCard({ other }: { other: OtherEntity }) {
  const { entity } = other
  let content: ReactNode
  if (other.type === 'FAQPage') {
    const questions = (Array.isArray(entity.mainEntity) ? entity.mainEntity : [entity.mainEntity]).filter(Boolean) as Record<string, unknown>[]
    content = (
      <dl className="space-y-2 text-sm">
        {questions.map((question, index) => (
          <div key={index}>
            <dt className="font-medium">{cleanText(plain(question.name))}</dt>
            <dd className="text-muted-foreground">{cleanText(plain((question.acceptedAnswer as Record<string, unknown> | undefined)?.text))}</dd>
          </div>
        ))}
      </dl>
    )
  } else if (other.type === 'BreadcrumbList') {
    const items = (Array.isArray(entity.itemListElement) ? entity.itemListElement : []) as Record<string, unknown>[]
    content = (
      <ol className="list-decimal space-y-1 pl-5 text-sm">
        {items.map((item, index) => <li key={index}>{plain(item.name)} <span className="text-muted-foreground [overflow-wrap:anywhere]">{plain(item.item)}</span></li>)}
      </ol>
    )
  } else content = <Fields entity={entity} />

  return (
    <details className={`${box} p-3`}>
      <summary className={summaryClass}>
        <span className="rounded bg-muted px-1.5 py-0.5 text-xs">{other.type}</span>
        <span className="min-w-0 truncate">{other.name || 'Bez názvu'}</span>
      </summary>
      <div className="mt-3 space-y-3">
        {content}
        <CopyJson source={other.source} />
      </div>
    </details>
  )
}

/**
 * Structured data of the page with its comparison to the product cards. #94 B10: the tariff price comparison is the
 * Inspector section Ceny a nabídky; `onOffers` points there instead of repeating it here.
 */
export function StructuredData({ data, stored = false, complete = false, onOffers }: { data: Pick<PageMetadata, 'structured' | 'offerCards' | 'url' | 'diagnostics'>; stored?: boolean; complete?: boolean; onOffers?: () => void }) {
  const report = useMemo(() => analyze(data.structured, data.offerCards, data.url, new Date(), priceCoverage(complete, data.diagnostics)), [data, complete])
  const [onlyProblems, setOnlyProblems] = useState(false)
  const problems = report.counts.mismatch + report.counts.warning + report.counts.review
  const products = onlyProblems
    ? report.products.filter((product) => problem(worst([...product.checks, ...product.offers.flatMap(({ checks }) => checks),
      ...product.properties.flatMap(({ checks }) => checks)])))
    : report.products

  const overview = onOffers && (report.products.length > 0 || !!data.offerCards?.length)
    ? <button type="button" className="block underline" onClick={onOffers}>Ceny nabídek a jejich porovnání s kartami jsou v sekci Ceny a nabídky</button> : null
  if (!data.structured.length) return <>{overview}<p>Stránka neobsahuje žádná strukturovaná data JSON-LD.</p></>

  return (
    <div className="space-y-4">
      <div aria-label="Souhrn kontroly" className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <dl className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          <div><dt className="inline text-muted-foreground">Produkty </dt><dd className="inline font-semibold">{report.products.length}</dd></div>
          {(['match', 'mismatch', 'warning', 'review', 'unknown'] as const).map((status) => (
            <div key={status} className="flex items-center gap-1.5">
              <Dot status={status} /><dt className="text-muted-foreground">{statusText[status]}</dt>
              <dd className="font-semibold" data-count={status}>{report.counts[status]}</dd>
            </div>
          ))}
        </dl>
        <button type="button" className={`${action} ml-auto`}
          aria-pressed={onlyProblems} onClick={() => setOnlyProblems(!onlyProblems)}>
          Jen problémy ({problems})
        </button>
      </div>

      {!onlyProblems && overview}
      {!report.cardsAvailable && (
        <p className="text-sm text-muted-foreground">{stored
          ? 'Uložená evidence neobsahuje obsah produktových karet. Porovnání s kartami je dostupné při aktuální analýze.'
          : 'Viditelný obsah karet není k dispozici. Porovnání s webem vyžaduje AXO Data Bridge 0.4.8 nebo novější.'}</p>
      )}

      {report.groups.map((group, index) => (onlyProblems ? null : (
        <details key={index} className={`${box} p-3`}>
          <summary className={summaryClass}>
            <span className="rounded bg-muted px-1.5 py-0.5 text-xs">{group.type}</span>
            <span className="min-w-0 truncate">{group.name || 'Bez názvu'}</span>
            <span className="text-xs font-normal text-muted-foreground">{group.variants} variant</span>
          </summary>
          <div className="mt-3 space-y-3 text-sm">
            {group.description && <p className="text-muted-foreground">{group.description}</p>}
            <Properties properties={group.properties} onlyProblems={false} />
            <CopyJson source={group.source} />
          </div>
        </details>
      )))}

      {products.length > 0
        ? <div className="grid gap-3">{products.map((product) => <ProductCard key={product.key} product={product} onlyProblems={onlyProblems} />)}</div>
        : <p className="text-sm text-muted-foreground">{onlyProblems ? 'Žádné problémy nebyly nalezeny.' : 'Ve strukturovaných datech není žádný produkt ani tarif.'}</p>}

      {report.unmatchedCards.length > 0 && (
        <details className={`${box} p-3`} open={onlyProblems}>
          <summary className={summaryClass}><Dot status="warning" />Karty na webu bez strukturovaných dat ({report.unmatchedCards.length})</summary>
          <ul className="mt-3 grid gap-3 md:grid-cols-2">
            {report.unmatchedCards.map((card, index) => <li key={index} className="rounded border border-border p-3"><WebCard card={card} /></li>)}
          </ul>
        </details>
      )}

      {!onlyProblems && report.others.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-sm font-medium">Další strukturovaná data ({report.others.length})</h2>
          {report.others.map((other, index) => <OtherCard key={index} other={other} />)}
        </div>
      )}

      {!onlyProblems && (
        <details className="text-sm">
          <summary className="cursor-pointer font-medium">Zdrojové JSON-LD bloky ({report.blocks.length})</summary>
          <div className="mt-2 space-y-2">{report.blocks.map((block, index) => <CopyJson key={index} source={block} />)}</div>
        </details>
      )}
    </div>
  )
}

import { covered } from '../../core/collector/coverage'
import { useState, type ReactNode } from 'react'
import { Bot, Check, ChevronDown, Code2, Copy as CopyGlyph, Globe, Link2, Search, TextAlignStart, Type } from 'lucide-react'
import type { Collection } from '../../core/collector/collector'
import { robotsState } from '../../core/collector/profile'
import { pageAddress } from '../../core/data/identity'
import './editorial.css'
import { characters, guides, lengthBand, mayBeCut, type LengthGuide } from './metadataRules'

type Data = Pick<Collection, 'url' | 'title' | 'metaTitle' | 'description' | 'canonical' | 'robots' | 'robotsHeader' | 'diagnostics'>

/** Fixed editorial scale. Real counts remain available beyond the marker. */
export function LengthMeter({ label, value, guide, compact }: { compact?: boolean; label: string; value: string; guide: LengthGuide }) {
  const count = characters(value)
  const band = lengthBand(count, guide)
  const cut = mayBeCut(value)
  const min = guide.min / guide.max * 100 + '%'
  const state = !count ? 'Chybí' : band === 'long' ? 'Přesah +' + (count-guide.max) : band === 'short' ? 'Do minima chybí ' + (guide.min-count) : 'V rozmezí'
  return <span data-meter={label} className={'astra-meter' + (compact ? ' compact' : '')} data-band={band}>
    <span className="astra-measure"><span>{compact ? label : 'Počet znaků'}</span>
      <b>{count}{cut ? '+' : ''}</b><span>{compact ? 'znaků' : state}</span>
      {compact && band === 'long' && <strong>{state}</strong>}</span>
    <span className="astra-ruler" role="meter" aria-label={label + ' · délka'} aria-valuemin={0} aria-valuemax={guide.max}
      aria-valuenow={Math.min(count,guide.max)} aria-valuetext={count + ' znaků, doporučeno ' + guide.min + '–' + guide.max + ', ' + state}>
      <span className="astra-range" style={{left:min}}/>
      <span className="astra-pointer" style={{width:Math.min(count/guide.max,1)*100+'%'}}/>
    </span>
    <span className="astra-ticks" aria-hidden><span>0</span><span style={{left:min}}>min. {guide.min}</span><span>max. {guide.max}</span></span>
    {cut && <span>Délka je nejméně {count} znaků. Text mohl být při sběru zkrácen.</span>}
  </span>
}

/** Copies one value; shared by Inspector and Preflight (#94 C3). */
export function Copy({ label, value }: { label: string; value: string }) {
  const [message, setMessage] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setMessage('Zkopírováno')
    } catch { setMessage('Kopírování se nezdařilo') }
  }
  if (!value) return null
  return <button className="ui-button ui-button-sm" aria-label={'Kopírovat ' + label} onClick={copy}>
    <span aria-live="polite">{message || 'Kopírovat'}</span>
  </button>
}

/** Indicative search result built from the collected values only; not a real result page (#94 R3, shared). */
export function SerpPreview({ data }: { data: Pick<Collection, 'url' | 'title' | 'description'> }) {
  return <figure className="rounded-lg border border-border p-3" data-serp="">
    <figcaption className="mb-2 text-xs font-medium text-muted-foreground">Orientační náhled ve vyhledávání</figcaption>
    <p className="text-xs [overflow-wrap:anywhere]">{data.url}</p>
    <p className="text-lg font-medium">{data.title || 'Titulek nedoložen'}</p>
    <p>{data.description || 'Popis nedoložen'}</p>
  </figure>
}

/** #94 I4 Basic UI: an icon that copies one value and shows a check for a moment after it succeeds. */
export function CopyIcon({ label, value }: { label: string; value: string }) {
  const [state, setState] = useState<'' | 'done' | 'failed'>('')
  if (!value) return null
  async function copy() {
    try { await navigator.clipboard.writeText(value); setState('done') } catch { setState('failed') }
    setTimeout(() => setState(''), 1500)
  }
  return <button type="button" className="icon-button" aria-label={'Kopírovat ' + label} data-tip={state === 'failed' ? 'Kopírování se nezdařilo' : 'Kopírovat ' + label} onClick={copy}>
    {state === 'done' ? <Check className="size-4" aria-hidden /> : <CopyGlyph className="size-4" aria-hidden />}
    <span className="sr-only" aria-live="polite">{state === 'done' ? 'Zkopírováno' : state === 'failed' ? 'Kopírování se nezdařilo' : ''}</span>
  </button>
}

/** One aligned row of the ledger: label and its measure on the left, the value with its meter and copy on the right. */
function Row({ label, note, value, guide, mono, children }: { label: string; note?: ReactNode; value: string; guide?: LengthGuide; mono?: boolean; children?: ReactNode }) {
  const Mark = mono ? Link2 : label === 'Description' ? TextAlignStart : Type
  return <div className="ledger-row" data-field={label}>
    <dt><Mark size={16} aria-hidden /><span className="font-semibold">{label}</span>
      {note && <span className="block text-xs text-muted-foreground tabular-nums">{note}</span>}</dt>
    <dd className="min-w-0">
      <span className="flex items-start gap-3">
        <span className={'min-w-0 flex-1 [overflow-wrap:anywhere] ' + (mono ? 'font-mono text-xs leading-6' : label === 'Title' ? 'text-lg font-semibold' : 'text-[15px]')}>{value || 'Nedoloženo'}</span>
        <CopyIcon label={label} value={value} />
      </span>
      {guide && <LengthMeter label={label} value={value} guide={guide} />}
      {children}
    </dd>
  </div>
}

/** #94 I4: all metadata values of the page as facts, with measurements, previews and evidence. No results. Variant 2 (Iris 17. 12. 2026). */
export function InspectorMetadata({ data, method, evidence }: { data: Data; method?: 'served-html' | 'rendered-dom'; evidence?: string[] }) {
  const canonical = pageAddress(data.canonical)
  const page = pageAddress(data.url)
  const relation = !data.canonical ? data.diagnostics?.canonicalInvalid ? 'Neplatná adresa' : covered(data.diagnostics,'canonical') ? 'Značka chybí' : 'Neověřeno' : !canonical ? 'Neplatná adresa' : canonical.href === page?.href ? 'Shodná s URL' : 'Jiná adresa než URL'
  const known = covered(data.diagnostics,'robots')
  const robots = robotsState(data.robots, data.robotsHeader, known)
  // The collector falls back to Title when <meta name="title"> is missing: only the masked HTML proves the tag.
  const metaTag = evidence ? evidence.some(tag => /^<meta\b[^>]*\bname="title"/i.test(tag)) ? 'přítomna' : covered(data.diagnostics,'metaEvidence') ? 'chybí' : 'nezjištěno' : 'nezjištěno'
  const distinct = data.metaTitle !== data.title && metaTag !== 'chybí'
  const directive = (value: string, explicit: boolean) => value === 'unknown' ? 'nezjištěno' : value + (explicit ? ' · explicitní' : ' · výchozí')
  const title = <Row label="Title" value={data.title} guide={covered(data.diagnostics,'title') ? guides.title : undefined} />
  return <div className="ledger pi-editorial" data-source={method === 'served-html' ? 'served-html' : 'rendered-dom'}>
    <div className="pi-sheet"><dl className="min-w-0">
      {distinct ? title : <div data-field="Meta Title">{title}</div>}
      {distinct && <Row label="Meta Title" value={data.metaTitle} guide={covered(data.diagnostics,'metaTitle') ? guides.title : undefined} />}
      <Row label="Description" value={data.description} guide={covered(data.diagnostics,'description') ? guides.description : undefined} />
      <Row label="Canonical" note={relation} value={data.canonical} mono>
        <span className="block pt-1 text-xs text-muted-foreground">Preferovaná adresa stránky pro vyhledávače. Sama o sobě nezaručuje indexaci.</span></Row>
      </dl>
      <details className="ledger-evidence" data-meta-evidence="">
        <summary><Code2 className="size-4" aria-hidden />HTML důkaz<ChevronDown size={16} aria-hidden /></summary>
        <div className="space-y-2 pt-2 text-sm">
          <p className="text-xs text-muted-foreground">Meta Title · {metaTag} · {method === 'served-html' ? 'HTML ze serveru' : 'vykreslený DOM'}</p>
          {evidence?.length ? <div className="relative"><pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded bg-muted p-3 pe-10 text-xs [overflow-wrap:anywhere]">{evidence.join('\n')}</pre>
            <span className="absolute end-1 top-1"><CopyIcon label="HTML důkaz" value={evidence.join('\n')} /></span></div>
            : <p className="text-xs">HTML značek je dostupné jen pro aktuální analýzu otevřené karty. Hodnoty jsou maskované.</p>}
        </div>
      </details>
    </div>
    <aside className="ledger-side">
      <figure className="space-y-2" data-serp="">
        <figcaption className="pi-sheet-label"><Search size={16} aria-hidden />Orientační SERP náhled</figcaption>
        <div className="serp-card">
          <div className="pi-serp-origin">
            <Globe size={26} aria-hidden />
            <p className="min-w-0"><b>{page?.hostname.replace(/^www\./, '')}</b>
              <span className="block truncate text-xs text-muted-foreground" title={page?.href}>
                {page ? [page.origin, ...page.pathname.split('/').filter(Boolean)].join(' › ') : data.url}
              </span>
            </p>
          </div>
          <p className="serp-title">{data.title || 'Titulek nedoložen'}</p>
          <p className="text-sm text-muted-foreground">{data.description || 'Popis nedoložen'}</p>
        </div>
      </figure>
      <div className="pi-robots" data-field="Robots">
        <p className="pi-sheet-label"><Bot size={17} aria-hidden />Robots</p>
        <dl className="robots-table">
          <dt>Indexace</dt><dd><code>{directive(robots.index, robots.explicitIndex)}</code></dd>
          <dt>Sledování odkazů</dt><dd><code>{directive(robots.follow, robots.explicitFollow)}</code></dd>
          <dt>Meta robots</dt><dd className="[overflow-wrap:anywhere]">{data.robots.length ? data.robots.map(r => r.name + ': ' + (r.content || 'prázdná direktiva')).join(' / ') : 'nenalezeno'}</dd>
          <dt>X-Robots-Tag</dt><dd>{robots.header === 'unavailable' ? 'nezjištěno' : data.robotsHeader || 'neuveden'}</dd>
        </dl>
      </div>
    </aside>
  </div>
}
export const o2Messages = {
  ok: 'V pořádku · začíná „O2 |“ a nemá duplicitní označení na konci.',
  missing: 'Meta Title chybí, pravidlo nelze ověřit.',
  unverified: 'Neověřeno · začíná „O2 |“, ale titulek mohl být při sběru zkrácen, takže jeho konec nelze zkontrolovat.',
  'missing-prefix': 'Chybí „O2 |“ na začátku.',
  'suffix-only': 'Označení O2 je na konci; mělo by být na začátku jako „O2 |“.',
  duplicate: 'Duplicitní označení · „O2“ na začátku i na konci.',
} as const

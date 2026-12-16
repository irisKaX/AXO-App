import { useState, type ReactNode } from 'react'
import type { Collection } from '../../core/collector/collector'
import { robotsState } from '../../core/collector/profile'
import { pageAddress } from '../../core/data/identity'
import { characters, guides, lengthBand, mayBeCut, type LengthGuide } from './metadataRules'

type Data = Pick<Collection, 'url' | 'title' | 'metaTitle' | 'description' | 'canonical' | 'robots' | 'robotsHeader' | 'diagnostics'>

const bands = {
  missing: 'chybí',
  short: 'pod orientačním rozsahem',
  within: 'v orientačním rozsahu',
  long: 'nad orientačním rozsahem',
} as const

/**
 * Actual length against the indicative range; the shaded band is the range, the bar the value.
 * Compact (Preflight, #86) colours the bar by the result. Otherwise (Inspector, #94 R4) it is an analytical
 * visualisation only: one neutral bar and the measured fact, without a result.
 */
export function LengthMeter({ label, value, guide, compact }: { compact?: boolean; label: string; value: string; guide: LengthGuide }) {
  const length = characters(value)
  const band = lengthBand(length, guide)
  const cut = mayBeCut(value)
  const scale = Math.max(guide.scale, length)
  const at = (n: number) => (n / scale * 100) + '%'
  return <div className="space-y-1" data-meter={label}>
    <div role="meter" aria-label={label + ' · délka'} aria-valuemin={0} aria-valuemax={scale} aria-valuenow={length}
      aria-valuetext={compact ? `${length} znaků${cut ? ', možná více' : ''}, ${bands[band]} ${guide.min}–${guide.max}`
        : `${length} znaků${cut ? ', možná více' : ''}, orientační rozsah ${guide.min}–${guide.max}`}
      className="relative h-2 max-w-md overflow-hidden rounded bg-accent">
      <div className="absolute inset-y-0 bg-input" style={{ left: at(guide.min), width: at(guide.max - guide.min) }} />
      <div className={compact ? 'absolute inset-y-0 left-0 ' + (band === 'within' ? 'bg-success' : 'bg-warning') : 'absolute inset-y-0 left-0 bg-primary'} style={{ width: at(length) }} />
    </div>
    <p className="text-xs text-muted-foreground">{length}{cut ? '+' : ''} znaků{compact ? '' : cut ? ' (hodnota mohla být při sběru zkrácena)' : ''} · orientačně {guide.min}–{guide.max}</p>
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

function Help({ children }: { children: ReactNode }) {
  return <details className="text-xs text-muted-foreground">
    <summary className="w-fit cursor-pointer" aria-label="Vysvětlení hodnoty">?</summary>
    <div className="mt-1 max-w-prose">{children}</div>
  </details>
}

function Field({ label, value, guide, help, children }: { label: string; value: string; guide?: LengthGuide; help?: ReactNode; children?: ReactNode }) {
  return <div className="space-y-1" data-field={label}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <dt className="font-semibold">{label}</dt>
      <Copy label={label} value={value} />
    </div>
    <dd className="space-y-1 [overflow-wrap:anywhere]">
      <p>{value || 'Neuvedeno'}</p>
      {guide && <LengthMeter label={label} value={value} guide={guide} />}
      {children}
      {help && <Help>{help}</Help>}
    </dd>
  </div>
}

/** #94 I4: all metadata values of the page as facts, with measurements, previews and evidence. No results. */
export function InspectorMetadata({ data, method, complete, evidence }: { data: Data; method?: 'served-html' | 'rendered-dom'; complete: boolean; evidence?: string[] }) {
  const same = data.metaTitle === data.title
  const source = method === 'served-html' ? 'v HTML ze serveru' : 've vykresleném DOM (včetně změn skriptem)'
  const canonical = pageAddress(data.canonical)
  const page = pageAddress(data.url)
  const relation = !data.canonical ? 'Značka canonical chybí.' : !canonical ? 'Hodnota není platná webová adresa.'
    : canonical.href === page?.href ? 'Odkazuje na tuto adresu.' : 'Odkazuje na jinou adresu.'
  const known = data.diagnostics?.incomplete ? !data.diagnostics.incomplete.includes('robots') : complete
  const robots = robotsState(data.robots, data.robotsHeader, known)
  const describe = (directive: string, explicit: boolean) => directive === 'unknown' ? 'nezjištěno' :
    directive + (explicit ? ' (explicitní)' : robots.header === 'unavailable' ? ' (výchozí podle meta, hlavička nezjištěna)' : ' (výchozí)')
  return <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
    <dl className="min-w-0 space-y-4">
      <Field label="Title" value={data.title} guide={guides.title}
        help={<>Text elementu &lt;title&gt; {source}; vyhledávače jej obvykle používají jako titulek výsledku. Délky jsou orientační, nikoli pevné limity vyhledávačů; zkrácení závisí na šířce textu.</>} />
      <Field label="Meta Title" value={data.metaTitle} guide={same ? undefined : guides.title}
        help={<>Hodnota &lt;meta name="title"&gt;, kterou používají některé CMS; není standardem vyhledávačů. Když značka chybí, AXO zobrazuje Title, proto shoda může znamenat chybějící značku i stejnou hodnotu.</>}>
        {same && data.title && <p className="text-xs text-muted-foreground">Shodný s Title</p>}
      </Field>
      <Field label="Description" value={data.description} guide={guides.description}
        help="Popis může sloužit jako úryvek ve výsledku vyhledávání. Vyhledávač jej může nahradit jiným textem stránky." />
      <Field label="Canonical" value={data.canonical}
        help="Preferovaná adresa stránky pro vyhledávače při více adresách se stejným obsahem. Je to doporučení, nikoli záruka indexace.">
        <p className="text-xs text-muted-foreground">{relation}</p>
      </Field>
      <div className="space-y-1" data-field="Robots">
        <dt className="font-semibold">Robots</dt>
        <dd>
          <dl className="grid grid-cols-[minmax(7rem,auto)_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
            <dt>Meta robots</dt><dd>{data.robots.length ? data.robots.map(r => r.name + ' · ' + (r.content || 'prázdná direktiva')).join(' / ') : 'Značka chybí (vyhledávače použijí výchozí chování)'}</dd>
            <dt>X-Robots-Tag</dt><dd>{robots.header === 'unavailable' ? 'Nezjištěno · HTTP hlavička není součástí snímku DOM' : data.robotsHeader || 'Neuveden'}</dd>
            <dt>Direktivy</dt><dd>{describe(robots.index, robots.explicitIndex)} · {describe(robots.follow, robots.explicitFollow)}</dd>
          </dl>
          <Help>Direktivy nedokládají skutečný stav ve vyhledávači. Hodnocení podle režimu CMS náhled nebo Živý web provádí Preflight.</Help>
        </dd>
      </div>
      <Field label="URL" value={data.url} />
    </dl>
    <div className="min-w-0 space-y-3">
      <SerpPreview data={data} />
      {!!evidence?.length && <details className="text-sm">
        <summary className="cursor-pointer underline">HTML důkaz · maskované značky</summary>
        <pre className="max-h-44 overflow-auto whitespace-pre-wrap rounded bg-muted p-2 text-xs">{evidence.join('\n')}</pre>
      </details>}
    </div>
  </div>
}

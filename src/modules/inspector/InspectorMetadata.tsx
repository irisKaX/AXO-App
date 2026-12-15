import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { AlertTriangle, Check, CheckCircle2, Copy, Info, Search, ShieldCheck, TextCursorInput, XCircle } from 'lucide-react'
import type { Collection } from '../../core/collector/collector'
import {
  characters, guides, lengthBand, mayBeCut, metadataChecks, pixelGuides, textWidth,
  type CheckStatus, type LengthGuide, type MetadataCheck, type MetadataField,
} from './metadataRules'

type Data = Pick<Collection, 'url' | 'title' | 'metaTitle' | 'description' | 'canonical' | 'robots'>

const bands = {
  missing: 'chybí',
  short: 'pod orientačním rozsahem',
  within: 'v orientačním rozsahu',
  long: 'nad orientačním rozsahem',
} as const

const bandPill = { missing: 'Chybí', short: 'Krátký', within: 'Optimální', long: 'Dlouhý' } as const
const bandStatus = { missing: 'bad', short: 'warn', within: 'ok', long: 'warn' } as const satisfies Record<string, CheckStatus>

const statusIcon = { bad: XCircle, warn: AlertTriangle, ok: CheckCircle2, info: Info }
const statusWord = { bad: 'Chyba', warn: 'Upozornění', ok: 'V pořádku', info: 'Informace' }

const tabs = [
  { id: 'values', label: 'Title a description', fields: ['title', 'metaTitle', 'description'] },
  { id: 'serp', label: 'Náhled ve vyhledávání', fields: [] },
  { id: 'index', label: 'Canonical a robots', fields: ['canonical', 'robots'] },
] as const
type Tab = typeof tabs[number]['id']

/** Copies a collected value; the icon confirms for a moment, the live region says it once. */
function CopyValue({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (!done) return
    const timer = setTimeout(() => setDone(false), 1600)
    return () => clearTimeout(timer)
  }, [done])
  if (!value) return null
  return <button type="button" className="meta-copy" data-done={done ? '' : undefined} aria-label={`Kopírovat ${label}`}
    onClick={() => navigator.clipboard.writeText(value).then(() => setDone(true), () => undefined)}>
    {done ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
    <span className="sr-only" aria-live="polite">{done ? 'Zkopírováno' : ''}</span>
  </button>
}

/**
 * Actual length against the indicative range. Three zones (short, indicative range, long), a marker at the
 * value and the measured width of the text in a desktop result font. All of it is orientation, not a limit.
 */
function LengthMeter({ label, value, guide, pixels }: { label: string; value: string; guide: LengthGuide; pixels?: { font: string; max: number } }) {
  const length = characters(value)
  const band = lengthBand(length, guide)
  const cut = mayBeCut(value)
  const scale = Math.max(guide.scale, length)
  const at = (n: number) => (n / scale * 100) + '%'
  const width = pixels && value ? textWidth(value, pixels.font) : undefined
  return <div className="meta-meter" data-meter={label} data-band={band}>
    <div role="meter" aria-label={label + ' · délka'} aria-valuemin={0} aria-valuemax={scale} aria-valuenow={length}
      aria-valuetext={`${length} znaků${cut ? ', možná více' : ''}, ${bands[band]} ${guide.min}–${guide.max}`}
      className="meta-meter-track" style={{ '--min': at(guide.min), '--max': at(guide.max), '--at': at(Math.min(length, scale)) } as CSSProperties}>
      <span className="meta-zone" data-zone="short" />
      <span className="meta-zone" data-zone="within" />
      <span className="meta-zone" data-zone="long" />
      {length > 0 && <span className="meta-marker"><span>{length}</span></span>}
    </div>
    <div className="meta-meter-scale" aria-hidden="true" style={{ '--min': at(guide.min), '--max': at(guide.max) } as CSSProperties}>
      <span>Krátký</span><span>Optimální {guide.min}–{guide.max}</span><span>Dlouhý</span>
    </div>
    <p className="meta-meter-note">{length} znaků{cut ? ', možná více (hodnota mohla být při sběru zkrácena)' : ''} · {bands[band]} · orientačně {guide.min}–{guide.max} (min. {guide.min}, optimum do {guide.max})
      {width !== undefined && <> · <span title="Šířka textu ve fontu výsledku vyhledávání na počítači, orientačně">≈ {width} / {pixels!.max} px</span></>}</p>
  </div>
}

/** One collected value: tag, verdict, value and its meter. */
function FieldCard({ field, tag, label, value, empty, pill, children, flash }: {
  field: MetadataField; tag: string; label: string; value: string; empty?: string
  pill?: { status: CheckStatus; text: string }; children?: ReactNode; flash: boolean
}) {
  return <section className="meta-field" data-field={field} data-flash={flash ? '' : undefined} aria-label={label}>
    <div className="meta-field-head">
      <h3>{label}</h3>
      <code>{tag}</code>
      {pill && <span className="meta-pill" data-status={pill.status}>{pill.text}</span>}
      <CopyValue value={value} label={label} />
    </div>
    <p className="meta-value" data-empty={value ? undefined : ''}>{value || empty || 'Chybí'}</p>
    {children}
  </section>
}

function Finding({ check, onOpen }: { check: MetadataCheck; onOpen: (check: MetadataCheck) => void }) {
  const Glyph = statusIcon[check.status]
  return <li className="meta-finding" data-status={check.status}>
    <button type="button" onClick={() => onOpen(check)} aria-label={`${statusWord[check.status]}: ${check.title}. Ukázat hodnotu`}>
      <Glyph className="meta-finding-icon" aria-hidden="true" />
      <span className="meta-finding-body">
        <strong>{check.title}</strong>
        <span>{check.detail}</span>
        {check.advice && <span className="meta-advice"><b>Doporučení:</b> {check.advice}</span>}
      </span>
    </button>
  </li>
}

/** Desktop result preview from collected values; the search engine may show different text. */
function SearchPreview({ data }: { data: Data }) {
  let host = data.url, path: string[] = []
  try {
    const address = new URL(data.url)
    host = address.host.replace(/^www\./, '')
    path = address.pathname.split('/').filter(Boolean).map(decodeURIComponent)
  } catch { /* shown as collected */ }
  const titleWidth = data.title ? textWidth(data.title, pixelGuides.title.font) : undefined
  return <div className="meta-serp">
    <div className="meta-serp-card">
      <div className="meta-serp-site">
        <span className="meta-serp-favicon" aria-hidden="true">{host.charAt(0).toUpperCase()}</span>
        <span><b>{host}</b><small>{[data.url.split('/').slice(0, 3).join('/'), ...path].join(' › ')}</small></span>
      </div>
      <p className="meta-serp-title" data-empty={data.title ? undefined : ''}>{data.title || 'Bez titulku'}</p>
      <p className="meta-serp-description" data-empty={data.description ? undefined : ''}>{data.description || 'Bez popisu. Vyhledávač vybere text ze stránky.'}</p>
    </div>
    <p className="meta-hint"><Search aria-hidden="true" />Orientační podoba výsledku na počítači z nasbíraných hodnot. Vyhledávač může titulek i popis přepsat.
      {titleWidth !== undefined && titleWidth > pixelGuides.title.max && ' Titulek je širší než obvyklých ' + pixelGuides.title.max + ' px, proto je zkrácen.'}</p>
  </div>
}

/** Metadata of Page Inspector (#55): a checks summary, values with indicative length meters, a result preview and explanations. */
export function InspectorMetadata({ data, method, reading }: { data: Data; method?: 'served-html' | 'rendered-dom'; reading?: boolean }) {
  const checks = useMemo(() => metadataChecks(data), [data])
  const problems = checks.filter(c => c.status === 'bad' || c.status === 'warn')
  const counts = { bad: 0, warn: 0, ok: 0, info: 0 }
  for (const c of checks) counts[c.status]++
  const [filter, setFilter] = useState<'problems' | 'all'>(problems.length ? 'problems' : 'all')
  const [tab, setTab] = useState<Tab>('values')
  const [flash, setFlash] = useState<{ field: MetadataField; n: number }>()
  const panel = useRef<HTMLDivElement>(null)
  const tabButtons = useRef<Array<HTMLButtonElement | null>>([])
  const same = data.metaTitle === data.title
  const source = method === 'served-html' ? 'v HTML ze serveru' : 've vykresleném DOM (včetně změn skriptem)'
  const shown = filter === 'problems' ? problems : checks
  const worst: CheckStatus = counts.bad ? 'bad' : counts.warn ? 'warn' : 'ok'
  const HeadGlyph = statusIcon[worst]
  const o2 = checks.find(c => c.id === 'o2')

  function open(check: MetadataCheck) {
    setTab(tabs.find(t => (t.fields as readonly string[]).includes(check.field))?.id ?? 'values')
    setFlash(current => ({ field: check.field, n: (current?.n ?? 0) + 1 }))
  }
  useEffect(() => {
    if (!flash) return
    panel.current?.querySelector(`[data-field="${flash.field}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    const timer = setTimeout(() => setFlash(undefined), 1400)
    return () => clearTimeout(timer)
  }, [flash])

  function keyTabs(key: string, index: number) {
    const next = { ArrowLeft: (index + tabs.length - 1) % tabs.length, ArrowRight: (index + 1) % tabs.length, Home: 0, End: tabs.length - 1 }[key]
    if (next === undefined) return false
    setTab(tabs[next].id)
    tabButtons.current[next]?.focus()
    return true
  }
  const tabCount = (id: Tab) => problems.filter(c => (tabs.find(t => t.id === id)!.fields as readonly string[]).includes(c.field)).length
  const flashing = (field: MetadataField) => flash?.field === field

  const titleBand = lengthBand(characters(data.title), guides.title)
  const descriptionBand = lengthBand(characters(data.description), guides.description)
  const metaBand = lengthBand(characters(data.metaTitle), guides.title)

  return <div className="meta-view" data-reading={reading ? '' : undefined} aria-busy={reading || undefined}>
    <aside className="meta-summary" aria-label="Souhrn kontrol metadat" data-status={worst}>
      <div className="meta-score">
        <span className="meta-score-icon"><HeadGlyph aria-hidden="true" /></span>
        <div>
          <p className="meta-score-title">{problems.length ? `${problems.length} ${problems.length === 1 ? 'problém' : problems.length < 5 ? 'problémy' : 'problémů'}` : 'Bez problémů'}</p>
          <p className="meta-score-sub">{checks.length} kontrol celkem</p>
        </div>
      </div>
      <div className="meta-bar" aria-hidden="true">
        {(['bad', 'warn', 'info', 'ok'] as const).map(s => counts[s] > 0 &&
          <span key={s} data-status={s} style={{ flexGrow: counts[s] }} />)}
      </div>
      <p className="meta-pills">
        {counts.bad > 0 && <span className="meta-pill" data-status="bad" data-solid="">{counts.bad} {counts.bad === 1 ? 'chyba' : counts.bad < 5 ? 'chyby' : 'chyb'}</span>}
        {counts.warn > 0 && <span className="meta-pill" data-status="warn" data-solid="">{counts.warn} {counts.warn === 1 ? 'upozornění' : 'upozornění'}</span>}
        {counts.ok > 0 && <span className="meta-pill" data-status="ok" data-solid="">{counts.ok} v pořádku</span>}
        {counts.info > 0 && <span className="meta-pill" data-status="info" data-solid="">{counts.info} {counts.info === 1 ? 'informace' : 'informace'}</span>}
      </p>
      <div className="meta-segment" role="group" aria-label="Zobrazené kontroly">
        <button type="button" aria-pressed={filter === 'problems'} disabled={!problems.length} onClick={() => setFilter('problems')}>Problémy ({problems.length})</button>
        <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>Všechny kontroly</button>
      </div>
      <ul className="meta-findings" key={filter}>
        {shown.map(check => <Finding key={check.id} check={check} onOpen={open} />)}
      </ul>
    </aside>

    <div className="meta-main">
      <div role="tablist" aria-label="Části metadat" className="meta-tabs">
        {tabs.map((t, index) => <button key={t.id} type="button" role="tab" id={`meta-tab-${t.id}`} aria-controls={`meta-panel-${t.id}`}
          aria-selected={tab === t.id} tabIndex={tab === t.id ? 0 : -1} ref={el => { tabButtons.current[index] = el }}
          onClick={() => setTab(t.id)} onKeyDown={event => { if (keyTabs(event.key, index)) event.preventDefault() }}>
          {t.label}{tabCount(t.id) > 0 && <span className="meta-tab-count" aria-label={`, ${tabCount(t.id)} k řešení`}>{tabCount(t.id)}</span>}
        </button>)}
      </div>
      <div ref={panel} className="meta-panels">
        <div role="tabpanel" id="meta-panel-values" aria-labelledby="meta-tab-values" hidden={tab !== 'values'} className="meta-panel">
          <FieldCard field="title" tag="<title>" label="Page Title" value={data.title} flash={flashing('title')}
            pill={{ status: bandStatus[titleBand], text: bandPill[titleBand] }}>
            <LengthMeter label="Page Title" value={data.title} guide={guides.title} pixels={pixelGuides.title} />
          </FieldCard>
          <FieldCard field="metaTitle" tag={'<meta name="title">'} label="Meta Title" flash={flashing('metaTitle')}
            value={data.metaTitle} empty="Chybí"
            pill={same && data.title ? { status: 'info', text: 'Shodný s Page Title' } : { status: bandStatus[metaBand], text: bandPill[metaBand] }}>
            {same && data.title ? <p className="meta-hint"><Info aria-hidden="true" />Značka &lt;meta name="title"&gt; chybí, nebo má stejnou hodnotu jako Page Title. AXO tyto dva případy nerozliší.</p>
              : <LengthMeter label="Meta Title" value={data.metaTitle} guide={guides.title} />}
            {o2 && <p className="meta-rule" data-rule="o2-title" data-status={o2.status} role={o2.status === 'ok' ? undefined : 'alert'}>
              <ShieldCheck aria-hidden="true" /><span><b>Pravidlo O2 · </b>{o2.title}. {o2.advice ?? o2.detail}</span></p>}
          </FieldCard>
          <FieldCard field="description" tag={'<meta name="description">'} label="Meta Description" value={data.description} flash={flashing('description')}
            pill={{ status: bandStatus[descriptionBand], text: bandPill[descriptionBand] }}>
            <LengthMeter label="Meta Description" value={data.description} guide={guides.description} pixels={pixelGuides.description} />
          </FieldCard>
          <p className="meta-explain"><TextCursorInput aria-hidden="true" /><span><b>Page Title</b> je text elementu &lt;title&gt; {source}; vyhledávače jej obvykle používají jako titulek výsledku.
            {' '}<b>Meta Title</b> je hodnota &lt;meta name="title"&gt;, kterou používají některé CMS; není standardem vyhledávačů.
            {' '}Když značka chybí, AXO zobrazuje Page Title, proto shoda může znamenat chybějící značku i stejnou hodnotu.
            {' '}Délky jsou orientační, nikoli pevné limity vyhledávačů; zkrácení ve výsledcích závisí na šířce textu.</span></p>
        </div>
        <div role="tabpanel" id="meta-panel-serp" aria-labelledby="meta-tab-serp" hidden={tab !== 'serp'} className="meta-panel">
          <SearchPreview data={data} />
        </div>
        <div role="tabpanel" id="meta-panel-index" aria-labelledby="meta-tab-index" hidden={tab !== 'index'} className="meta-panel">
          <FieldCard field="canonical" tag={'<link rel="canonical">'} label="Canonical" value={data.canonical} flash={flashing('canonical')}
            pill={checks.find(c => c.id === 'canonical') && { status: checks.find(c => c.id === 'canonical')!.status, text: data.canonical ? (checks.find(c => c.id === 'canonical')!.status === 'ok' ? 'Na sebe' : 'Jinam') : 'Chybí' }} />
          <FieldCard field="robots" tag={'<meta name="robots">'} label="Robots" flash={flashing('robots')}
            value={data.robots.map(r => r.name + ' ' + r.content).join(', ')} empty="neuvedeno"
            pill={{ status: checks.find(c => c.id === 'robots')!.status, text: checks.find(c => c.id === 'robots')!.status === 'ok' ? 'Indexovat' : 'noindex' }} />
          <p className="meta-explain"><Info aria-hidden="true" /><span><b>Canonical</b> je preferovaná adresa stránky pro vyhledávače při více adresách se stejným obsahem. Je to doporučení, nikoli záruka indexace.</span></p>
        </div>
      </div>
      <p className="meta-url">Analyzovaná adresa · <span>{data.url}</span></p>
    </div>
  </div>
}

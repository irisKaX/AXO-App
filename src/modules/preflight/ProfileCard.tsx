import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { outcome, outcomes, type Finding, type InspectorSection, type Outcome } from './rules'

export const sections = {
  offers: 'Ceny a platnost nabídek',
  Metadata: 'Metadata a indexace',
  Social: 'Social',
  'Structured Data': 'Strukturovaná data',
  Headings: 'Nadpisy',
  Images: 'Obrázky',
  Links: 'CTA a odkazy',
  responsive: 'Responzivní náhledy',
} as const
export type Section = keyof typeof sections
const problem = (f: Finding) => f.status === 'Chyba' || f.status === 'Varování'
const colors: Record<string, string> = { Chyba: 'bg-destructive', Varování: 'bg-warning', 'V pořádku': 'bg-success' }
const id = (section: Section) => 'profile-' + section.replace(' ', '-')
/** Priority of the section badge: a verdict wins over manual checks and checks not started (#86). */
const rank: Outcome[] = ['Chyba', 'Varování', 'Neověřeno', 'V pořádku', 'Nepoužije se', 'Ruční ověření', 'Nespuštěno']

/**
 * #86: subjects that a section shows next to their value with `Verdict`. Every other finding of the section is
 * listed once under its content, so no finding is shown twice and none is lost.
 */
const placed = new Set(['title', 'description', 'metaTitle', 'canonical', 'robots', 'viewport', 'snapshot',
  'og:title', 'og:description', 'og:image', 'og:url', 'render:1440', 'render:768', 'render:390',
  'images:Chybí ALT', 'images:Prázdný ALT', 'images:Bez zdrojových rozměrů', 'images:Nenačtené'])
/** Image checks shown at the statistic that filters the same images (Images.tsx). */
export const imageChecks = ['Chybí ALT', 'Prázdný ALT', 'Bez zdrojových rozměrů', 'Nenačtené']

export function jump(section: Section) {
  const card = document.getElementById(id(section))
  card?.focus({ preventScroll: true })
  card?.scrollIntoView({ block: 'start' })
}

export function Dot({ status }: { status: string }) {
  return <span aria-hidden className={'inline-block size-2 shrink-0 rounded-full ' + (colors[status] ?? 'bg-input')} />
}

const Findings = createContext<Finding[]>([])

/** One finding: its result in one line, the evidence and reason only when it is not a clean pass. */
function Row({ finding }: { finding: Finding }) {
  const result = outcome(finding)
  return <li className="space-y-0.5 py-1.5" data-finding={finding.title}>
    <strong className="flex items-center gap-2 font-medium"><Dot status={finding.status} /><span>{finding.title} · {result}</span></strong>
    {result !== 'V pořádku' && <>
      <p>{finding.evidence}</p>
      <p className="text-muted-foreground">{finding.reason} {finding.advice}</p>
    </>}
  </li>
}

/**
 * #86: the state of a value right beside its name: a dot and the short result. Assistive technology also hears
 * the name of the check; the name is not repeated visibly. With several checks the most severe one is shown.
 */
export function Mark({ subject }: { subject: string }) {
  const rows = useContext(Findings).filter(f => f.subject === subject)
  if (!rows.length) return null
  const f = [...rows].sort((a,b) => rank.indexOf(outcome(a)) - rank.indexOf(outcome(b)))[0]
  return <span className="inline-flex items-center gap-1.5 text-xs font-normal" data-mark={subject}>
    <Dot status={f.status} /><span className="sr-only">{f.title} · </span>{outcome(f)}</span>
}

/** A status dot for a compact control such as a statistic; the check's name and result are read out (#86). */
export function StatusDot({ subject }: { subject: string }) {
  const rows = useContext(Findings).filter(f => f.subject === subject)
  if (!rows.length) return null
  const f = [...rows].sort((a,b) => rank.indexOf(outcome(a)) - rank.indexOf(outcome(b)))[0]
  return <><Dot status={f.status} /><span className="sr-only">{f.title} · {outcome(f)} · </span></>
}

/**
 * The explanation of a value's checks, only when there is something to explain (#86). `label` and `value` are what
 * the view already shows, so neither is repeated.
 */
export function Verdict({ subject, label, value }: { subject: string; label?: string; value?: string }) {
  const rows = useContext(Findings).filter(f => f.subject === subject && outcome(f) !== 'V pořádku' && outcome(f) !== 'Nepoužije se')
  if (!rows.length) return null
  return <ul className="space-y-0.5 text-sm" data-verdict={subject}>{rows.map((f,i) => <li key={i}>
    {f.title !== label && <strong className="mr-1 inline-flex items-center gap-1.5 font-medium"><Dot status={f.status} />{f.title} · {outcome(f)}</strong>}
    {f.evidence !== value && <span>{f.evidence} </span>}
    <span className="text-muted-foreground">{f.reason} {f.advice}</span>
  </li>)}</ul>
}

/** Long content scrolls inside its component instead of stretching the page (#86). */
export function ScrollList({ label, children }: { label: string; children: ReactNode }) {
  return <div role="region" aria-label={label} tabIndex={0}
    className="max-h-96 overflow-auto overscroll-contain rounded-lg border border-border px-2 focus-visible:outline-2">{children}</div>
}

function List({ rows, label }: { rows: Finding[]; label: string }) {
  const list = <ul className="divide-y divide-border">{rows.map((f,i) => <Row key={i} finding={f} />)}</ul>
  return rows.length > 6 ? <ScrollList label={label}>{list}</ScrollList> : list
}

const inspectorSection: Record<Section, string> = {
  offers: 'Offers', Metadata: 'Metadata', Social: 'Social', 'Structured Data': 'Structured Data', Headings: 'Headings',
  Images: 'Images', Links: 'Links', responsive: 'Display',
}
/** #94 P2: the order of the findings: what blocks publication first, then what still needs verification. */
const priorities = ['Chyba', 'Varování', 'Neověřeno', 'Ruční ověření', 'Nespuštěno'] as const
const passed = (f: Finding) => outcome(f) === 'V pořádku' || outcome(f) === 'Nepoužije se'

/** #94 P1: one answer first. Ready only when nothing is left unverified or not run. */
export function verdict(findings: Finding[]) {
  const count = (o: Outcome) => findings.filter(f => outcome(f) === o).length
  const errors = count('Chyba'), warnings = count('Varování')
  const pending = count('Neověřeno') + count('Ruční ověření') + count('Nespuštěno')
  const state = errors ? 'Chyba' : warnings ? 'Varování' : pending ? 'Neověřeno' : 'V pořádku'
  const title = errors ? 'Před publikací opravte chyby' : warnings ? 'Bez chyb · varování k posouzení'
    : pending ? 'Bez chyb v provedených kontrolách' : 'Připraveno k publikaci'
  const parts = [errors && errors + ' ' + (errors === 1 ? 'chyba' : errors < 5 ? 'chyby' : 'chyb'),
    warnings && warnings + ' ' + (warnings === 1 ? 'varování' : 'varování'), pending && pending + ' k ověření']
    .filter(Boolean).join(' · ')
  return { state, title, detail: parts || 'Všechny provedené kontroly prošly a žádná nezůstala neověřená.' }
}

/** #94 P3: Metadata and Social values open their own field in Page Inspector. */
const fields: Record<string, string> = { title: 'Title', metaTitle: 'Meta Title', description: 'Description', canonical: 'Canonical',
  robots: 'Robots', 'og:title': 'og:title', 'og:description': 'og:description', 'og:image': 'og:image', 'og:url': 'og:url' }
export const itemOf = (f: Finding) => f.item ?? (f.subject && fields[f.subject] ? 'field:' + fields[f.subject] : undefined)

/** #94 B2/P4: passed checks and checks that do not apply are counted apart. */
function passedLabel(findings: Finding[]) {
  const ok = findings.filter(f => outcome(f) === 'V pořádku').length, na = findings.filter(f => outcome(f) === 'Nepoužije se').length
  return 'Úspěšné kontroly · ' + ok + (na ? ' · nepoužije se · ' + na : '')
}

export function ProfileGrid({ findings, children, tabId, source, at, context }: {
  findings: Finding[]; children: Record<Section, ReactNode>; tabId?: number; source: string; at: number
  /** #94 P3: the affected occurrence of a finding on the page, with its live localisation where one exists. */
  context?: (finding: Finding) => ReactNode
}) {
  const [grouping, setGrouping] = useState<'severity' | 'area'>('severity')
  const [filter, setFilter] = useState<'Vše' | Outcome>('Vše')
  const [target, setTarget] = useState<Section>()
  // A finding opens its section in the area view; focus moves there once it is rendered.
  useEffect(() => {
    if (grouping !== 'area' || !target) return
    jump(target)
    setTarget(undefined)
  }, [grouping, target])
  const link = (section: Section, item?: string) => '#/inspector?' + new URLSearchParams({
    ...(tabId === undefined ? {} : { tab: String(tabId) }), detail: inspectorSection[section], source, at: String(at), ...(item ? { item } : {}),
  })
  const cards = (Object.keys(sections) as Section[]).map(section => {
    const rows = findings.filter(f => (f.section ?? 'Metadata') === section)
    const selected = rows.filter(f => filter === 'Vše' || filter === outcome(f))
    const renders = rows.filter(f => f.subject?.startsWith('render:'))
    // Responsive: until a width is measured, the section's own check has not run, whatever the viewport says.
    const status = renders.length && renders.every(f => outcome(f) === 'Nespuštěno') ? 'Nespuštěno'
      : rank.find(s => rows.some(f => outcome(f) === s)) ?? 'Neověřeno'
    return { section, rows, problems: rows.filter(problem), selected, status }
  })
  const severity = grouping === 'severity'
  const shown = (section: Section) => severity ? section === 'responsive' : filter === 'Vše' || cards.some(c => c.section === section && c.selected.length)
  const summary = verdict(findings)
  const open = (section: Section) => { setFilter('Vše'); setGrouping('area'); setTarget(section) }
  return <Findings.Provider value={findings}>
    <section aria-label="Výsledek kontroly" data-verdict-summary={summary.state} className="widget space-y-1">
      <p className="flex items-center gap-2 text-lg font-semibold"><Dot status={summary.state} />{summary.title}</p>
      <p className="text-sm">{summary.detail}</p>
      {summary.state === 'Neověřeno' && <p className="text-xs text-muted-foreground">Připraveno AXO uvede, až žádná kontrola nezůstane neověřená, ruční nebo nespuštěná.</p>}
    </section>
    <div role="group" aria-label="Seskupení nálezů" className="flex flex-wrap items-center gap-2 text-sm">
      <span>Seskupit</span>
      {([['severity', 'Podle závažnosti'], ['area', 'Podle oblasti']] as const).map(([value, label]) =>
        <button key={value} className="ui-button ui-button-sm" aria-pressed={grouping === value} onClick={() => setGrouping(value)}>{label}</button>)}
    </div>
    {severity ? <div className="space-y-4" data-grouping="severity">
      {priorities.map(o => {
        const rows = findings.filter(f => outcome(f) === o)
        if (!rows.length) return null
        return <section key={o} aria-label={o + ' · ' + rows.length} className="space-y-2">
          <h2 className="flex items-center gap-2 text-base font-semibold"><Dot status={o} />{o} · {rows.length}</h2>
          <ul className="grid items-start gap-2 lg:grid-cols-2">{rows.map((f, i) => <FindingCard key={i} finding={f} context={context?.(f)}
            onOpen={() => open(f.section ?? 'Metadata')} href={link(f.section ?? 'Metadata', itemOf(f))} />)}</ul>
        </section>
      })}
      {!findings.some(f => !passed(f)) && <p>Žádný nález. Všechny provedené kontroly prošly.</p>}
    </div> : <nav aria-label="Souhrn kontrol" className="space-y-3" data-grouping="area">
      <div className="flex flex-wrap items-center gap-2">
        {(['Vše', ...outcomes] as const).map(s => {
          const count = s === 'Vše' ? findings.length : findings.filter(f => outcome(f) === s).length
          return (s === 'Vše' || count > 0) && <button key={s} className="ui-button ui-button-sm" aria-pressed={s === filter}
            onClick={() => setFilter(s)}>{s !== 'Vše' && <Dot status={s} />}{s} · {count}</button>
        })}
      </div>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {cards.map(({ section, status, problems, selected }) => <button key={section}
          className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-2 py-2 text-left text-xs sm:text-sm hover:bg-muted disabled:opacity-50"
          disabled={filter !== 'Vše' && !selected.length} onClick={() => jump(section)}>
          <span>{sections[section]}</span>
          <span className="flex items-center gap-1.5 font-semibold tabular-nums">
            <Dot status={filter === 'Vše' ? status : filter} />
            <span className="sr-only">{filter === 'Vše' ? status + ', počet chyb a varování' : filter}</span>
            {filter === 'Vše' ? problems.length : selected.length}
          </span>
        </button>)}
      </div>
      <p className="text-xs text-muted-foreground" role="status">{filter === 'Vše'
        ? 'Čísla u sekcí uvádějí počet chyb a varování. Ruční ověření a nespuštěné kontroly se počítají zvlášť, mimo Neověřeno.'
        : 'Zobrazeny jsou jen sekce s výsledkem ' + filter + '. Výběrem Vše se vrátíte k celému přehledu.'}</p>
    </nav>}
    {/* #94 review A/B: every section stays mounted in both groupings, so measurements such as og:image and the state of
        the sections never depend on the chosen view; the severity view shows only the responsive renders (P6). */}
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {cards.map(({ section, status, rows, selected }) => {
        // Problems first, then the rest; each finding once (values carry their own Verdict).
        // Price and validity results are shown in the tariff cards themselves (subjects `offers:*`).
        const listed = (filter === 'Vše' ? rows.filter(f => !f.subject || !(placed.has(f.subject) || f.subject.startsWith('offers:'))) : selected)
          .sort((a,b) => rank.indexOf(outcome(a)) - rank.indexOf(outcome(b)))
        const open = listed.filter(f => !passed(f)), ok = listed.filter(passed)
        return <article key={section} id={id(section)} tabIndex={-1} aria-labelledby={id(section) + '-title'} hidden={!shown(section)}
          className={'widget min-w-0 scroll-mt-6 space-y-3 rounded-lg focus-visible:outline-2 ' + (section === 'offers' || section === 'responsive' ? 'lg:col-span-2' : '')}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold" id={id(section) + '-title'}>{sections[section]}</h2>
            {!severity && <span className="flex items-center gap-1.5 rounded-full border border-border px-2 py-1 text-xs font-medium"><Dot status={status} />{status}</span>}
          </div>
          {!severity && filter !== 'Vše' && <List rows={listed} label={sections[section] + ' · ' + filter} />}
          {children[section]}
          {!severity && filter === 'Vše' && listed.length > 0 && <section aria-label={'Kontroly · ' + sections[section]} className="space-y-1">
            <h3 className="font-medium">Kontroly · {listed.length}</h3>
            {open.length > 0 && <List rows={open} label={'Kontroly · ' + sections[section]} />}
            {/* #94 P4: passed checks on demand. */}
            {ok.length > 0 && <details><summary className="cursor-pointer text-sm">{passedLabel(ok)}</summary>
              <List rows={ok} label={'Úspěšné kontroly · ' + sections[section]} /></details>}
          </section>}
          {!severity && <a className="inline-block underline underline-offset-2" href={link(section)}>Detail v Inspectoru · {sectionLabel[section]}</a>}
        </article>
      })}
    </div>
    {severity && <details className="widget" data-passed="">
      <summary className="cursor-pointer font-medium">{passedLabel(findings.filter(passed))}</summary>
      <List rows={findings.filter(passed)} label="Úspěšné kontroly" />
    </details>}
  </Findings.Provider>
}

const sectionLabel: Record<Section, string> = {
  offers: 'Ceny a nabídky', Metadata: 'Metadata', Social: 'Social (OG)', 'Structured Data': 'Strukturovaná data', Headings: 'Nadpisy',
  Images: 'Obrázky', Links: 'Odkazy a CTA', responsive: 'Zobrazení',
}

/** #94 P3: one finding: why it matters, what to do, its evidence in context, and where to see it. */
function FindingCard({ finding, href, onOpen, context }: { finding: Finding; href: string; onOpen: () => void; context?: ReactNode }) {
  const section = finding.section ?? 'Metadata'
  return <li className="widget min-w-0 space-y-1 text-sm" data-finding={finding.title}>
    <p className="flex items-center gap-2 font-medium"><Dot status={finding.status} /><span>{finding.title} · {outcome(finding)}</span></p>
    <p className="text-xs text-muted-foreground">{sections[section]}</p>
    {finding.evidence && <p className="[overflow-wrap:anywhere]"><span className="text-muted-foreground">Doklad · </span>{finding.evidence}</p>}
    {context && <div className="space-y-1 rounded bg-muted p-2 text-xs [overflow-wrap:anywhere]" data-finding-context="">{context}</div>}
    <p className="text-muted-foreground">{finding.reason} {finding.advice}</p>
    <p className="flex flex-wrap gap-x-3 text-xs">
      <button className="underline" onClick={onOpen}>Zobrazit v sekci</button>
      <a className="underline" href={href}>{itemOf(finding) ? 'Otevřít v Inspectoru' : 'Detail v Inspectoru'} · {sectionLabel[section]}</a>
    </p>
  </li>
}

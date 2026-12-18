import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { ChevronRight, ExternalLink, RotateCw, X } from 'lucide-react'
import { outcome, outcomes, type Finding, type InspectorSection, type Outcome } from './rules'

export const sections = {
  Metadata: 'Metadata a indexace',
  Headings: 'Nadpisy',
  Links: 'Odkazy a CTA',
  Images: 'Obrázky',
  offers: 'Ceny a nabídky',
  'Structured Data': 'Strukturovaná data',
  Social: 'Social (OG)',
  responsive: 'Responzivita',
} as const
/** #94 Preflight 01: what each area checks, shown on the setup cards. */
export const areaNotes: Record<keyof typeof sections, string> = {
  Metadata: 'Titulek, popis, canonical, meta robots a indexace.',
  Headings: 'Jediný H1, návaznost úrovní H1–H6 a prázdné nadpisy.',
  Links: 'Cílové URL, pojmenování tlačítek a kotvy na stránce.',
  Images: 'ALT popisky, načtení a doložené rozměry obrázků.',
  offers: 'Shoda cen na stránce s JSON-LD a platnost nabídek.',
  'Structured Data': 'Syntaxe a povinné vlastnosti entit Schema.org.',
  Social: 'Open Graph titulek, popis a náhledový obrázek.',
  responsive: 'Náhledy Desktop, Tablet a Mobil se snímají samostatně.',
}
export type Section = keyof typeof sections
const problem = (f: Finding) => f.status === 'Chyba' || f.status === 'Varování'
const colors: Record<string, string> = { Chyba: 'bg-destructive', Varování: 'bg-warning', 'V pořádku': 'bg-success', Neověřeno: 'bg-info', Probíhá: 'bg-info' }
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
  return <li className="space-y-0.5 py-1.5" data-finding={finding.title} data-outcome={result}>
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
const pending = (o: Outcome) => o === 'Neověřeno' || o === 'Ruční ověření' || o === 'Nespuštěno'
const plural = (n: number, one: string, few: string, many: string) => n + ' ' + (n === 1 ? one : n > 1 && n < 5 ? few : many)

/** #94 P1: one answer first. Ready only when nothing is left unverified or not run. */
export function verdict(findings: Finding[]) {
  const count = (o: Outcome) => findings.filter(f => outcome(f) === o).length
  const errors = count('Chyba'), warnings = count('Varování')
  const open = count('Neověřeno') + count('Ruční ověření') + count('Nespuštěno')
  const state = errors ? 'Chyba' : warnings ? 'Varování' : open ? 'Neověřeno' : 'V pořádku'
  const title = errors ? 'Před publikací opravte chyby' : warnings ? 'Před publikací projděte varování'
    : open ? 'Bez chyb · zbývá ověřit' : 'Připraveno k publikaci'
  const parts = [errors && plural(errors, 'chyba', 'chyby', 'chyb'), warnings && warnings + ' varování', open && open + ' k ověření']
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

/** #94 Preflight: the outcome as a small coloured chip. */
export function OutcomeChip({ value }: { value: Outcome | string }) {
  return <span className="status-chip" data-outcome={value}><Dot status={value} />{value === 'Ruční ověření' ? 'Ruční' : value}</span>
}

/** The four equal result filters of the Stitch results (Chyby, Varování, K ověření, V pořádku). */
const groups = { errors: 'Chyby', warnings: 'Varování', pending: 'K ověření', passed: 'V pořádku' } as const
type Group = keyof typeof groups
const groupOf = (f: Finding): Group => { const o = outcome(f); return o === 'Chyba' ? 'errors' : o === 'Varování' ? 'warnings' : pending(o) ? 'pending' : 'passed' }
const groupStatus: Record<Group, string> = { errors: 'Chyba', warnings: 'Varování', pending: 'Neověřeno', passed: 'V pořádku' }

export function ProfileGrid({ findings, children, tabId, source, at, context, meta, onRun, runLabel }: {
  findings: Finding[]; children: Record<Section, ReactNode>; tabId?: number; source: string; at: number
  /** #94 P3: the affected occurrence of a finding on the page, with its live localisation where one exists. */
  context?: (finding: Finding) => ReactNode
  /** Scope, profile, time and source of this result. */
  meta?: ReactNode
  onRun?: () => void; runLabel?: string
}) {
  const [grouping, setGrouping] = useState<'severity' | 'area'>('severity')
  const [filter, setFilter] = useState<Group>()
  const [open, setOpen] = useState<Finding>()
  const [target, setTarget] = useState<Section>()
  const [showPassed, setShowPassed] = useState(false)
  // A finding opens its section in the area view; focus moves there once it is rendered.
  useEffect(() => {
    if (grouping !== 'area' || !target) return
    jump(target)
    setTarget(undefined)
  }, [grouping, target])
  // The detail of a finding comes into view when it opens (Preflight 05).
  useEffect(() => { if (open) document.querySelector('[data-finding-detail]')?.scrollIntoView({ block: 'nearest' }) }, [open])
  // A new result closes a detail that no longer exists.
  useEffect(() => { if (open && !findings.some(f => f.title === open.title && f.section === open.section)) setOpen(undefined) }, [findings, open])
  const link = (section: Section, item?: string) => '#/inspector?' + new URLSearchParams({
    ...(tabId === undefined ? {} : { tab: String(tabId) }), detail: inspectorSection[section], source, at: String(at), ...(item ? { item } : {}),
  })
  const cards = (Object.keys(sections) as Section[]).map(section => {
    const rows = findings.filter(f => (f.section ?? 'Metadata') === section)
    const renders = rows.filter(f => f.subject?.startsWith('render:'))
    // Responsive: until a width is measured, the section's own check has not run, whatever the viewport says.
    const status = renders.length && renders.every(f => outcome(f) === 'Nespuštěno') ? 'Nespuštěno'
      : rank.find(s => rows.some(f => outcome(f) === s)) ?? 'Neověřeno'
    return { section, rows, problems: rows.filter(problem), status }
  })
  const severity = grouping === 'severity'
  const summary = verdict(findings)
  const count = (g: Group) => findings.filter(f => groupOf(f) === g).length
  const outcomeCount = (o: Outcome) => findings.filter(f => outcome(f) === o).length
  const pendingNote = 'K ověření: ' + [plural(outcomeCount('Neověřeno'), 'neověřená', 'neověřené', 'neověřených'),
    plural(outcomeCount('Ruční ověření'), 'ruční', 'ruční', 'ručních'), plural(outcomeCount('Nespuštěno'), 'nespuštěná', 'nespuštěné', 'nespuštěných')].join(' · ')
  const toSection = (section: Section) => { setOpen(undefined); setGrouping('area'); setTarget(section) }
  const listed = findings.filter(f => filter ? groupOf(f) === filter : !passed(f))
    .sort((a, b) => (priorities as readonly string[]).indexOf(outcome(a)) - (priorities as readonly string[]).indexOf(outcome(b)))
  const ready = summary.state === 'V pořádku'
  const passedList = <details className="passed-list" data-passed="" open={showPassed} onToggle={e => setShowPassed((e.target as HTMLDetailsElement).open)}>
    <summary className="cursor-pointer text-sm font-medium">{passedLabel(findings.filter(passed))}</summary>
    <List rows={findings.filter(passed)} label="Úspěšné kontroly" />
  </details>
  return <Findings.Provider value={findings}>
    <section aria-label="Výsledek kontroly" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="verdict-badge" data-verdict-summary={summary.state} title={summary.detail}><Dot status={summary.state} />{summary.title}</p>
        <p className="text-xs text-muted-foreground" data-result-meta="">{meta}{meta ? ' · ' : ''}Celkem {findings.length} výsledků</p>
      </div>
      {/* #94 Preflight: four equal filters; each shows only its group, a second click shows the open findings again. */}
      <div role="group" aria-label="Výsledky podle závažnosti · filtr" className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {(Object.keys(groups) as Group[]).map(g => <button key={g} type="button" className="stat-filter result-filter" data-group={g} aria-pressed={filter === g}
          onClick={() => { setFilter(filter === g ? undefined : g); setGrouping('severity'); setOpen(undefined) }}>
          <span className="flex items-center gap-2"><Dot status={groupStatus[g]} />{groups[g]}</span><b>{count(g)}</b></button>)}
      </div>
    </section>
    {ready && severity && !filter ? <section aria-label="Oblasti kontroly" className="space-y-3" data-grouping="severity">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Všechny oblasti prošly bez nálezů ({cards.filter(c => c.rows.length).length} / {cards.length})</h2>
      </div>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">{cards.map(c => <button key={c.section} type="button" className="area-row" onClick={() => toSection(c.section)}>
        <span className="font-medium">{sections[c.section]}</span><OutcomeChip value={c.rows.length ? c.status : 'Nespuštěno'} /></button>)}</div>
      {passedList}
    </section> : <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
        <button type="button" className="ui-button ui-button-sm" onClick={() => { setShowPassed(true); setFilter(undefined); setGrouping('severity')
          requestAnimationFrame(() => document.querySelector('[data-passed]')?.scrollIntoView({ block: 'nearest' })) }}>
          <Dot status="V pořádku" />{plural(count('passed'), 'úspěšná kontrola', 'úspěšné kontroly', 'úspěšných kontrol')} sbaleno</button>
        <span className="text-muted-foreground">{pendingNote}</span>
        <span role="group" aria-label="Seskupení nálezů" className="segmented ms-auto">
          {([['severity', 'Podle závažnosti'], ['area', 'Podle oblasti']] as const).map(([value, label]) =>
            <button key={value} type="button" aria-pressed={grouping === value} onClick={() => { setGrouping(value); setOpen(undefined) }}>{label}</button>)}
        </span>
      </div>
      {severity && <div data-grouping="severity" className={open ? 'finding-split' : 'space-y-3'}>
        {open ? <>
          <ul className="finding-list" aria-label="Nálezy">{listed.map((f, i) => <li key={i} data-finding={f.title} data-outcome={outcome(f)}>
            <button type="button" data-open-detail="" aria-current={f === open || undefined} onClick={() => setOpen(f)}>
              <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><OutcomeChip value={outcome(f)} />{sections[f.section ?? 'Metadata']}</span>
              <span className="block font-semibold">{f.title}</span><ChevronRight className="size-4 flex-none" aria-hidden /></button></li>)}</ul>
          <FindingDetail finding={open} context={context?.(open)} href={link(open.section ?? 'Metadata', itemOf(open))}
            onSection={() => toSection(open.section ?? 'Metadata')} onClose={() => setOpen(undefined)} />
        </> : <>
          <div className="finding-table" role="table" aria-label="Nálezy">
            <div role="row" className="finding-head"><span role="columnheader">Stav</span><span role="columnheader">Nález</span>
              <span role="columnheader">Oblast</span><span role="columnheader" className="text-right">Akce</span></div>
            {(['errors', 'warnings', 'pending', 'passed'] as Group[]).map(g => {
              const rows = listed.filter(f => groupOf(f) === g)
              if (!rows.length) return null
              const label = g === 'errors' ? plural(rows.length, 'chyba', 'chyby', 'chyb') : g === 'warnings' ? rows.length + ' varování'
                : g === 'pending' ? plural(rows.length, 'kontrola', 'kontroly', 'kontrol') + ' k ověření' : plural(rows.length, 'úspěšná kontrola', 'úspěšné kontroly', 'úspěšných kontrol')
              return <section key={g} aria-label={groups[g] + ' · ' + rows.length} role="rowgroup">
                <h3 className="finding-group">{label}</h3>
                <ul>{rows.map((f, i) => <li key={i} role="row" data-finding={f.title} data-outcome={outcome(f)}>
                  <span role="cell"><OutcomeChip value={outcome(f)} /></span>
                  <span role="cell" className="min-w-0"><span className="block font-semibold">{f.title}</span>
                    {f.evidence && <span className="block truncate text-xs text-muted-foreground" title={f.evidence}>{f.evidence}</span>}</span>
                  <span role="cell" className="text-muted-foreground">{sections[f.section ?? 'Metadata']}</span>
                  <span role="cell" className="flex items-center justify-end gap-1">
                    <a className="icon-button" href={link(f.section ?? 'Metadata', itemOf(f))} title={'Otevřít v Inspectoru · ' + sectionLabel[f.section ?? 'Metadata']}
                      aria-label={'Otevřít v Inspectoru · ' + f.title}><ExternalLink className="size-4" aria-hidden /></a>
                    <button type="button" className="ui-button ui-button-sm" data-open-detail="" onClick={() => setOpen(f)}>Detail</button></span>
                </li>)}</ul>
              </section>
            })}
            {!listed.length && <p className="p-3 text-sm">{filter ? 'V této skupině není žádný výsledek.' : 'Žádný nález. Všechny provedené kontroly prošly.'}</p>}
          </div>
          {filter !== 'passed' && passedList}
        </>}
      </div>}
    </>}
    {!severity && <nav aria-label="Souhrn kontrol" className="space-y-3" data-grouping="area">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {cards.map(({ section, status, problems }) => <button key={section} type="button" className="area-row" onClick={() => jump(section)}>
          <span>{sections[section]}</span>
          <span className="flex items-center gap-1.5 font-semibold tabular-nums"><Dot status={status} />
            <span className="sr-only">{status + ', počet chyb a varování'}</span>{problems.length}</span>
        </button>)}
      </div>
      <p className="text-xs text-muted-foreground" role="status">Čísla u oblastí uvádějí počet chyb a varování. Ruční ověření a nespuštěné kontroly se počítají zvlášť, mimo Neověřeno.</p>
    </nav>}
    {/* #94 review A/B: every section stays mounted in both groupings, so measurements such as og:image and the state of
        the sections never depend on the chosen view; the severity view shows only the responsive renders (P6). */}
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {cards.map(({ section, status, rows }) => {
        // Problems first, then the rest; each finding once (values carry their own Verdict).
        // Price and validity results are shown in the tariff cards themselves (subjects `offers:*`).
        const own = rows.filter(f => !f.subject || !(placed.has(f.subject) || f.subject.startsWith('offers:')))
          .sort((a,b) => rank.indexOf(outcome(a)) - rank.indexOf(outcome(b)))
        const problems = own.filter(f => !passed(f)), ok = own.filter(passed)
        const shown = severity ? section === 'responsive' && !open && (rows.length > 0 || !!children[section]) : true
        return <article key={section} id={id(section)} tabIndex={-1} aria-labelledby={id(section) + '-title'} hidden={!shown || !rows.length && section !== 'responsive'}
          className={'widget min-w-0 scroll-mt-6 space-y-3 rounded-lg focus-visible:outline-2 ' + (section === 'offers' || section === 'responsive' ? 'lg:col-span-2' : '')}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold" id={id(section) + '-title'}>{sections[section]}</h2>
            {!severity && <OutcomeChip value={status} />}
          </div>
          {children[section]}
          {!severity && own.length > 0 && <section aria-label={'Kontroly · ' + sections[section]} className="space-y-1">
            <h3 className="font-medium">Kontroly · {own.length}</h3>
            {problems.length > 0 && <List rows={problems} label={'Kontroly · ' + sections[section]} />}
            {/* #94 P4: passed checks on demand. */}
            {ok.length > 0 && <details><summary className="cursor-pointer text-sm">{passedLabel(ok)}</summary>
              <List rows={ok} label={'Úspěšné kontroly · ' + sections[section]} /></details>}
          </section>}
          {!severity && <a className="inline-block underline underline-offset-2" href={link(section)}>Detail v Inspectoru · {sectionLabel[section]}</a>}
        </article>
      })}
    </div>
    {ready && onRun && <footer className="preflight-footer"><span>Kompletní kontrola dokončena bez chyb, varování a nevyřízených kontrol.</span>
      <button type="button" className="ui-button ui-button-primary" onClick={onRun}><RotateCw className="size-4" aria-hidden />{runLabel ?? 'Zkontrolovat znovu'}</button></footer>}
  </Findings.Provider>
}

const sectionLabel: Record<Section, string> = {
  offers: 'Ceny a nabídky', Metadata: 'Metadata', Social: 'Social (OG)', 'Structured Data': 'Strukturovaná data', Headings: 'Nadpisy',
  Images: 'Obrázky', Links: 'Odkazy a CTA', responsive: 'Zobrazení',
}

/** #94 P3 / Preflight 05: one finding: its evidence in context, why it matters and what to do, and where to see it. */
function FindingDetail({ finding, href, onSection, onClose, context }: { finding: Finding; href: string; onSection: () => void; onClose: () => void; context?: ReactNode }) {
  const section = finding.section ?? 'Metadata'
  return <aside className="finding-detail" aria-label={'Detail nálezu · ' + finding.title} data-finding-detail={finding.title}>
    <header className="flex items-start gap-2">
      <div className="min-w-0 flex-1 space-y-1">
        <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><OutcomeChip value={outcome(finding)} />{sections[section]}</p>
        <h3 className="text-lg font-semibold">{finding.title}</h3>
      </div>
      <button type="button" className="icon-button" aria-label="Zavřít detail" onClick={onClose}><X className="size-4" aria-hidden /></button>
    </header>
    {finding.evidence && <p className="[overflow-wrap:anywhere]"><span className="text-muted-foreground">Doklad · </span>{finding.evidence}</p>}
    {context && <div className="space-y-1 rounded-md border border-border bg-muted p-3 text-xs [overflow-wrap:anywhere]" data-finding-context="">{context}</div>}
    {(finding.reason || finding.advice) && <p className="rounded-md border border-border p-3">{finding.reason}{finding.advice && <><br /><b className="font-medium">Doporučení:</b> {finding.advice}</>}</p>}
    <footer className="mt-auto flex flex-wrap items-center gap-2 border-t border-border pt-3">
      <button type="button" className="ui-button ui-button-sm" onClick={onSection}>Zobrazit v oblasti</button>
      <a className="ui-button ui-button-sm ui-button-primary ms-auto" href={href}>{itemOf(finding) ? 'Otevřít v Inspectoru' : 'Detail v Inspectoru'} · {sectionLabel[section]}<ExternalLink className="size-4" aria-hidden /></a>
    </footer>
  </aside>
}

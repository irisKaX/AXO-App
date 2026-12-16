import { useState, type ReactNode } from 'react'
import { shownStatus, shownStatuses, type Finding, type InspectorSection } from './rules'
import { Check, Dot } from './Check'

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
const id = (section: Section) => 'profile-' + section.replace(' ', '-')
// A section is as good as its worst real result; manual and not-run checks only when nothing else is known.
const order = ['Chyba','Varování','Neověřeno','V pořádku','Ruční ověření','Nespuštěno','Nepoužije se']

export function jump(section: Section) {
  const card = document.getElementById(id(section))
  card?.focus({ preventScroll: true })
  card?.scrollIntoView({ block: 'start' })
}

/** #86: findings with a `subject` are shown by their section beside the value; the others are listed once below it. */
export function ProfileGrid({ findings, children, tabId, source, at }: {
  findings: Finding[]; children: Record<Section, ReactNode>; tabId?: number; source: string; at: number
}) {
  const [filter, setFilter] = useState('Vše')
  const cards = (Object.keys(sections) as Section[]).map(section => {
    const rows = findings.filter(f => (f.section ?? 'Metadata') === section)
    const problems = rows.filter(problem)
    const selected = rows.filter(f => filter === 'Vše' || filter === shownStatus(f))
    return { section, problems, selected, status: order.find(s => rows.some(f => shownStatus(f) === s)) ?? 'Nespuštěno' }
  })
  const count = (s: string) => findings.filter(f => shownStatus(f) === s).length
  return <>
    <nav aria-label="Souhrn kontrol" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {['Vše', ...shownStatuses].filter(s => s === 'Vše' || count(s)).map(s => <button key={s} className="ui-button ui-button-sm" aria-pressed={s === filter}
          onClick={() => setFilter(s)}>{s !== 'Vše' && <Dot status={s} />}{s} · {s === 'Vše' ? findings.length : count(s)}</button>)}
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
        ? 'Čísla u sekcí uvádějí počet chyb a varování. Ruční ověření a nespuštěné kontroly se do Neověřeno nepočítají.'
        : count(filter) ? 'Sekce s výsledkem ' + filter + ' jsou aktivní, níže vidíte jen tyto kontroly.' : 'Žádná kontrola s tímto výsledkem.'}</p>
    </nav>
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {cards.map(({ section, status, selected }) => {
        const detail: InspectorSection = section === 'offers' ? 'Structured Data' : section === 'responsive' ? 'Metadata' : section
        const rest = selected.filter(f => !f.subject).sort((a,b) => order.indexOf(shownStatus(a)) - order.indexOf(shownStatus(b)))
        return <article key={section} id={id(section)} tabIndex={-1} aria-labelledby={id(section) + '-title'}
          className={'widget min-w-0 scroll-mt-6 space-y-3 rounded-lg focus-visible:outline-2 ' + (section === 'offers' || section === 'responsive' ? 'lg:col-span-2' : '')}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold" id={id(section) + '-title'}>{sections[section]}</h2>
            <span className="flex items-center gap-1.5 rounded-full border border-border px-2 py-1 text-xs font-medium"><Dot status={status} />{status}</span>
          </div>
          {children[section]}
          {rest.length > 0 && <section aria-label={'Kontroly · ' + sections[section]} className="space-y-1 border-t border-border pt-2">
            <h3 className="font-medium">Kontroly · {rest.length}</h3>
            <ul className="divide-y divide-border">{rest.map((f,i) => <li key={i} className="py-1.5">
              <p className="text-sm font-medium">{f.title}</p><Check finding={f} compact />
              {shownStatus(f) === 'V pořádku' && f.evidence && <p className="text-xs text-muted-foreground">{f.evidence}</p>}
            </li>)}</ul>
          </section>}
          {section !== 'responsive' && <a className="inline-block underline underline-offset-2" href={'#/inspector?' + new URLSearchParams({
            ...(tabId === undefined ? {} : { tab: String(tabId) }), detail, source, at: String(at),
          })}>Page Inspector · {section === 'Images' ? 'Galerie' : detail}</a>}
        </article>
      })}
    </div>
  </>
}

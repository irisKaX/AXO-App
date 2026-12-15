import { useState, type ReactNode } from 'react'
import { statuses, type Finding, type InspectorSection } from './rules'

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

export function jump(section: Section) {
  const card = document.getElementById(id(section))
  card?.focus({ preventScroll: true })
  card?.scrollIntoView({ block: 'start' })
}

function Dot({ status }: { status: string }) {
  return <span aria-hidden className={'inline-block size-2 shrink-0 rounded-full ' + (colors[status] ?? 'bg-input')} />
}

export function ProfileGrid({ findings, children, tabId, source, at }: {
  findings: Finding[]; children: Record<Section, ReactNode>; tabId?: number; source: string; at: number
}) {
  const [filter, setFilter] = useState('Vše')
  const cards = (Object.keys(sections) as Section[]).map(section => {
    const rows = findings.filter(f => area(f) === section)
    const problems = rows.filter(problem)
    const selected = rows.filter(f => filter === 'Vše' || filter === f.status)
    return { section, problems, selected, status: ['Chyba','Varování','Neověřeno','V pořádku','Nepoužije se'].find(s => rows.some(f => f.status === s)) ?? 'Neověřeno' }
  })
  return <>
    <nav aria-label="Souhrn kontrol" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {['Vše', ...statuses].map(s => <button key={s} className="ui-button ui-button-sm" aria-pressed={s === filter}
          onClick={() => setFilter(s)}>{s !== 'Vše' && <Dot status={s} />}{s} · {s === 'Vše' ? findings.length : findings.filter(f => f.status === s).length}</button>)}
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
      <p className="text-xs text-muted-foreground" role="status">{filter === 'Vše' ? 'Čísla u sekcí uvádějí počet chyb a varování. Vyberte sekci pro přechod na její výsledky.'
        : findings.some(f => f.status === filter) ? 'Filtr vybírá podrobnosti kontrol. Chyby a varování zůstávají viditelné.' : 'Žádná kontrola s tímto výsledkem.'}</p>
    </nav>
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {cards.map(({ section, status, problems, selected }) => {
        const detail: InspectorSection = section === 'offers' ? 'Structured Data' : section === 'responsive' ? 'Metadata' : section
        const others = selected.filter(f => !problem(f))
        return <article key={section} id={id(section)} tabIndex={-1} aria-labelledby={id(section) + '-title'}
          className={'widget min-w-0 scroll-mt-6 space-y-3 rounded-lg focus-visible:outline-2 ' + (section === 'offers' || section === 'responsive' ? 'lg:col-span-2' : '')}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold" id={id(section) + '-title'}>{sections[section]}</h2>
            <span className="flex items-center gap-1.5 rounded-full border border-border px-2 py-1 text-xs font-medium"><Dot status={status} />{status}</span>
          </div>
          {children[section]}
          {problems.length > 0 && <Findings rows={problems} />}
          {others.length > 0 && <details key={filter} open={filter !== 'Vše'}>
            <summary className="cursor-pointer font-medium">{filter === 'Vše' ? 'Další kontroly a důkazy' : filter} · {others.length}</summary>
            <Findings rows={others} />
          </details>}
          {section !== 'responsive' && <a className="inline-block underline underline-offset-2" href={'#/inspector?' + new URLSearchParams({
            ...(tabId === undefined ? {} : { tab: String(tabId) }), detail, source, at: String(at),
          })}>Page Inspector · {section === 'Images' ? 'Galerie' : detail}</a>}
        </article>
      })}
    </div>
  </>
}

function area(f: Finding): Section {
  if (f.section) return f.section
  if (f.category === 'Mobilní zobrazení') return 'responsive'
  return 'Metadata'
}

function Findings({ rows }: { rows: Finding[] }) {
  return <ul className="divide-y divide-border">
    {rows.map((f,i) => <li className="space-y-1 py-2" key={i}>
      <strong className="flex items-center gap-2"><Dot status={f.status} />{f.title} · {f.status}</strong>
      <p>{f.evidence}</p>
      <p className="text-muted-foreground">{f.reason} {f.advice}</p>
    </li>)}
  </ul>
}

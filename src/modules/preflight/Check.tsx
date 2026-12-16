import type { ReactNode } from 'react'
import { shownStatus, type Finding } from './rules'

/**
 * #86 shared presentation of Preflight results: a status beside the value it describes, evidence on demand,
 * statistics that filter, and long lists scrolled in place. Existing tokens and utilities only.
 */
const colors: Record<string, string> = { Chyba: 'bg-destructive', Varování: 'bg-warning', 'V pořádku': 'bg-success' }

export function Dot({ status }: { status: string }) {
  return <span aria-hidden className={'inline-block size-2 shrink-0 rounded-full ' + (colors[status] ?? 'bg-input')} />
}

/** One finding beside its value. A passing check stays one line; anything else names its reason, details on demand. */
export function Check({ finding, compact }: { finding?: Finding; compact?: boolean }) {
  if (!finding) return null
  const status = shownStatus(finding)
  const passed = status === 'V pořádku' || status === 'Nepoužije se'
  return <div className="text-xs" data-check={status}>
    <p className="flex flex-wrap items-center gap-x-1.5"><Dot status={status} /><strong>{status}</strong>
      {!compact && finding.subject && finding.title !== finding.subject && <span>· {finding.title}</span>}
      {!passed && <span className="text-muted-foreground">· {finding.reason}</span>}</p>
    {!passed && <details>
      <summary className="cursor-pointer text-muted-foreground">Důkaz a doporučení</summary>
      <p>{finding.evidence}</p>
      <p className="text-muted-foreground">{finding.advice}</p>
    </details>}
  </div>
}

/** The findings of one subject, e.g. `title` or `render:768`. */
export function checks(findings: Finding[], subject: string) {
  return findings.filter(f => f.subject === subject).map((f,i) => <Check key={i} finding={f} compact />)
}

/** Statistics that select: one pressed button per group with its count. */
export function Filters({ label, value, counts, onChange }: {
  label: string; value: string; counts: Record<string, number>; onChange: (value: string) => void
}) {
  return <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1">
    {Object.entries(counts).filter(([key,n]) => n || key === value).map(([key,n]) =>
      <button key={key} type="button" aria-pressed={key === value} onClick={() => onChange(key)}
        className={'ui-button ui-button-sm' + (key === value ? ' ui-button-primary' : '')}>{key} · {n}</button>)}
  </div>
}

/** A long list scrolled inside its section instead of growing the page. */
export function Scroll({ label, children }: { label: string; children: ReactNode }) {
  return <div role="region" aria-label={label} tabIndex={0}
    className="max-h-96 overflow-auto overscroll-contain rounded-lg border border-border focus-visible:outline-2">{children}</div>
}

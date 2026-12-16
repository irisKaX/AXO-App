import { useState, type ReactNode } from 'react'
import { checks } from './Check'
import type { Finding } from './rules'
import { robotsState } from '../../core/collector/profile'
import { LengthMeter, o2Messages } from '../inspector/InspectorMetadata'
import { guides, isO2, o2Title, type LengthGuide } from '../inspector/metadataRules'
import type { Collection } from '../../core/collector/collector'

function Value({ label, value, guide, children }: { label: string; value: string; guide?: LengthGuide; children?: ReactNode }) {
  const [message, setMessage] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setMessage('Zkopírováno')
    } catch { setMessage('Kopírování se nezdařilo') }
  }
  return <div className="space-y-1">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <strong>{label}</strong>
      {value && <button className="ui-button ui-button-sm" aria-label={'Kopírovat ' + label} onClick={copy}>
        <span aria-live="polite">{message || 'Kopírovat'}</span>
      </button>}
    </div>
    <p>{value || 'Nedoloženo'}</p>
    {guide && <LengthMeter compact label={label} value={value} guide={guide} />}
    {children}
  </div>
}

type Data = Pick<Collection,'title' | 'metaTitle' | 'description' | 'url' | 'canonical' | 'robots' | 'robotsHeader' | 'diagnostics'>

export function Metadata({ data, complete, evidence, findings = [] }: { evidence?: string[]; data: Data; complete: boolean; findings?: Finding[] }) {
  const known = data.diagnostics?.incomplete ? !data.diagnostics.incomplete.includes('robots') : complete
  const robots = robotsState(data.robots,data.robotsHeader,known)
  const describe = (directive: string, explicit: boolean) => directive === 'unknown' ? 'Neověřeno' :
    directive + (explicit ? ' (explicitní)' : ' (výchozí)')
  return <>
    <Value label="Title" value={data.title} guide={guides.title}>{checks(findings,'Title')}
      {data.metaTitle === data.title && checks(findings,'Meta Title')}</Value>
    {data.metaTitle !== data.title && <Value label="Meta Title" value={data.metaTitle} guide={guides.title}>{checks(findings,'Meta Title')}</Value>}
    {isO2(data.url) && <p>O2 · {o2Messages[o2Title(data.metaTitle)]}</p>}
    <Value label="Description" value={data.description} guide={guides.description}>{checks(findings,'Description')}</Value>
    <Value label="Canonical" value={data.canonical}>{checks(findings,'Canonical')}</Value>
    {/* #86: declaration (meta, header) and actual indexing are three different facts. */}
    <dl className="space-y-2">
      <div><dt className="font-semibold">Meta robots</dt>
        <dd>{data.robots.length ? data.robots.map((r,i) => <span className="block" key={i}>{r.name} · {r.content || 'prázdná direktiva'}</span>) : 'Neuvedeno'}</dd></div>
      <div><dt className="font-semibold">HTTP X-Robots-Tag</dt>
        <dd>{robots.header === 'unavailable' ? 'Neověřeno · hlavička není součástí snímku DOM, zvolte Uložené HTML ze serveru' : data.robotsHeader || 'Neuvedena'}</dd></div>
      <div><dt className="font-semibold">Výsledné direktivy</dt>
        <dd>{describe(robots.index,robots.explicitIndex)} · {describe(robots.follow,robots.explicitFollow)}</dd>
        <dd>{checks(findings,'robots')}</dd></div>
      <div><dt className="font-semibold">Skutečná indexace</dt><dd>Neověřuje se · deklarace nedokládá stav ve vyhledávači</dd></div>
    </dl>
    {data.diagnostics && <Value label="Jazyk dokumentu" value={data.diagnostics.lang}>{checks(findings,'Jazyk dokumentu')}</Value>}
    {!!evidence?.length && <details>
      <summary className="cursor-pointer">HTML důkaz · maskované značky</summary>
      <pre className="max-h-44 overflow-auto whitespace-pre-wrap rounded bg-muted p-2 text-xs">{evidence.join('\n')}</pre>
    </details>}
    <figure className="rounded-lg border border-border p-3">
      <figcaption className="mb-2 text-xs font-medium text-muted-foreground">Orientační náhled ve vyhledávání</figcaption>
      <p className="text-xs">{data.url}</p>
      <p className="text-lg font-medium">{data.title || 'Titulek nedoložen'}</p>
      <p>{data.description || 'Popis nedoložen'}</p>
    </figure>
  </>
}

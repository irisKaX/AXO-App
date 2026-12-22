import { covered } from '../../core/collector/coverage'
import { useState } from 'react'
import { robotsState } from '../../core/collector/profile'
import { LengthMeter, o2Messages } from '../inspector/InspectorMetadata'
import { guides, isO2, o2Title, type LengthGuide } from '../inspector/metadataRules'
import type { Collection } from '../../core/collector/collector'
import { Mark, Verdict } from './ProfileCard'

function Value({ label, value, guide, subject }: { label: string; value: string; guide?: LengthGuide; subject?: string }) {
  const [message, setMessage] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setMessage('Zkopírováno')
    } catch { setMessage('Kopírování se nezdařilo') }
  }
  return <div className="space-y-1">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <strong className="flex items-center gap-2">{label}{subject && <Mark subject={subject} />}</strong>
      {value && <button className="ui-button ui-button-sm" aria-label={'Kopírovat ' + label} onClick={copy}>
        <span aria-live="polite">{message || 'Kopírovat'}</span>
      </button>}
    </div>
    <p>{value || 'Nedoloženo'}</p>
    {guide && <LengthMeter compact label={label} value={value} guide={guide} />}
    {subject && <Verdict subject={subject} label={label} value={value} />}
  </div>
}

type Data = Pick<Collection,'title' | 'metaTitle' | 'description' | 'url' | 'canonical' | 'robots' | 'robotsHeader' | 'diagnostics'>

export function Metadata({ data, evidence }: { evidence?: string[]; data: Data }) {
  const known = covered(data.diagnostics,'robots')
  const robots = robotsState(data.robots,data.robotsHeader,known)
  // #86 F1: without the header only an explicit restriction is certain; a default is not proven.
  const describe = (directive: string, explicit: boolean) => directive === 'unknown' ? 'Neověřeno' :
    directive + (explicit ? ' (explicitní)' : robots.header === 'unavailable' ? ' (výchozí podle meta, hlavička neověřena)' : ' (výchozí)')
  return <>
    <Value label="Title" value={data.title} guide={covered(data.diagnostics,'title') ? guides.title : undefined} subject="title" />
    {data.metaTitle !== data.title && <Value label="Meta Title" value={data.metaTitle} guide={covered(data.diagnostics,'metaTitle') ? guides.title : undefined} />}
    {isO2(data.url) && <div><p className="flex flex-wrap items-center gap-2"><strong>Meta Title O2</strong><Mark subject="metaTitle" /></p>
      <p>{o2Messages[o2Title(data.metaTitle)]}</p><Verdict subject="metaTitle" label="Meta Title O2" value={data.metaTitle} /></div>}
    <Value label="Description" value={data.description} guide={covered(data.diagnostics,'description') ? guides.description : undefined} subject="description" />
    <Value label="Canonical" value={data.canonical} subject="canonical" />
    <div className="space-y-1">
      <strong className="flex items-center gap-2">Indexace<Mark subject="robots" /></strong>
      <dl className="grid grid-cols-[minmax(7rem,auto)_minmax(0,1fr)] gap-x-3 gap-y-1">
        <dt>Meta robots</dt><dd>{data.robots.length ? data.robots.map(r => r.name + ' · ' + (r.content || 'prázdná direktiva')).join(' / ') : known ? 'Neuvedeno' : 'Neověřeno'}</dd>
        <dt>X-Robots-Tag</dt><dd>{robots.header === 'unavailable' ? 'Neověřeno · HTTP hlavička není součástí snímku DOM' : data.robotsHeader || 'Neuveden'}</dd>
        <dt>Výsledek direktiv</dt><dd>{describe(robots.index,robots.explicitIndex)} · {describe(robots.follow,robots.explicitFollow)}</dd>
        <dt>Skutečná indexace</dt><dd>Neověřuje se · direktivy nedokládají stav ve vyhledávači</dd>
      </dl>
      <Verdict subject="robots" label="Robots" />
    </div>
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

import { useState } from 'react'
import { robotsState } from '../../core/collector/profile'
import { LengthMeter, o2Messages } from '../inspector/InspectorMetadata'
import { guides, isO2, o2Title, type LengthGuide } from '../inspector/metadataRules'
import type { Collection } from '../../core/collector/collector'

function Value({ label, value, guide }: { label: string; value: string; guide?: LengthGuide }) {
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
  </div>
}

type Data = Pick<Collection,'title' | 'metaTitle' | 'description' | 'url' | 'canonical' | 'robots' | 'robotsHeader' | 'diagnostics'>

export function Metadata({ data, complete, evidence }: { evidence?: string[]; data: Data; complete: boolean }) {
  const known = data.diagnostics?.incomplete ? !data.diagnostics.incomplete.includes('robots') : complete
  const robots = robotsState(data.robots,data.robotsHeader,known)
  const describe = (directive: string, explicit: boolean) => directive === 'unknown' ? 'Neověřeno' :
    directive + (explicit ? ' (explicitní)' : ' (výchozí)')
  return <>
    <Value label="Title" value={data.title} guide={guides.title} />
    {data.metaTitle !== data.title && <Value label="Meta Title" value={data.metaTitle} guide={guides.title} />}
    {isO2(data.url) && <p>O2 · {o2Messages[o2Title(data.metaTitle)]}</p>}
    <Value label="Description" value={data.description} guide={guides.description} />
    <Value label="Canonical" value={data.canonical} />
    <div>
      <strong>Robots</strong>
      {data.robots.map((r,i) => <p key={i}>{r.name} · {r.content || 'prázdná direktiva'}</p>)}
      <p>X-Robots-Tag · {robots.header === 'unavailable' ? 'Neověřeno' : data.robotsHeader || 'Neuveden'}</p>
      <p>{describe(robots.index,robots.explicitIndex)} · {describe(robots.follow,robots.explicitFollow)}</p>
      <p className="text-xs text-muted-foreground">Výsledek platí pro získané direktivy. Skutečná indexace není ověřena.</p>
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

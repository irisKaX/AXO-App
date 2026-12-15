import { useState } from 'react'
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

type Data = Pick<Collection,'title' | 'metaTitle' | 'description' | 'url' | 'canonical' | 'robots' | 'diagnostics'>

export function Metadata({ data, complete }: { data: Data; complete: boolean }) {
  const known = data.diagnostics?.incomplete ? !data.diagnostics.incomplete.includes('robots') : complete
  return <>
    <Value label="Title" value={data.title} guide={guides.title} />
    {data.metaTitle !== data.title && <Value label="Meta Title" value={data.metaTitle} guide={guides.title} />}
    {isO2(data.url) && <p>O2 · {o2Messages[o2Title(data.metaTitle)]}</p>}
    <Value label="Description" value={data.description} guide={guides.description} />
    <Value label="Canonical" value={data.canonical} />
    <div>
      <strong>Robots</strong>
      {data.robots.map((r,i) => <p key={i}>{r.name} · {r.content || 'prázdná direktiva'}</p>)}
      {!data.robots.length && <p>{known ? 'Výchozí index, follow' : 'Neověřeno'}</p>}
      <p className="text-xs text-muted-foreground">Meta direktivy nedokládají skutečnou indexaci ani HTTP hlavičky.</p>
    </div>
    <figure className="rounded-lg border border-border p-3">
      <figcaption className="mb-2 text-xs font-medium text-muted-foreground">Orientační náhled ve vyhledávání</figcaption>
      <p className="text-xs">{data.url}</p>
      <p className="text-lg font-medium">{data.title || 'Titulek nedoložen'}</p>
      <p>{data.description || 'Popis nedoložen'}</p>
    </figure>
  </>
}

import { useState } from 'react'
import type { PageMetadata } from '../../core/bridge/bridge'
import { headingTarget, locateHeading, locateMessages } from '../xray/locate'
import { characters } from './metadataRules'
import { HtmlEvidence } from './HtmlEvidence'

type Heading = PageMetadata['headings'][number]
type Props = {
  /** The complete collected list in DOM order, including headings outside the page content (#32). */
  headings: Heading[]
  complete: boolean
  /** Live tab, evidence URL and the read's locator; only for the current analysis of an open tab. */
  locate?: { tabId: number; url: string; locator: string }
  /** #94 P3: `level:N`, `visibility:hidden` or `heading:<index>` from a Preflight finding. */
  item?: string
}

const places = { content: 'Obsah stránky', global: 'Globální prvky', all: 'Celá stránka' } as const
const visibilities = { all: 'Vše', visible: 'Viditelné', hidden: 'Skryté', srOnly: 'Jen pro čtečky' } as const
const state = (h: Heading) => h.srOnly ? 'srOnly' : h.hidden ? 'hidden' : 'visible'
const stateText = { visible: 'viditelný', hidden: 'skrytý', srOnly: 'jen pro čtečky' } as const

/**
 * #94 I5: the real H1–H6 structure in DOM order as facts: counts that filter by level, placement and visibility,
 * one compact row per heading with its live localisation and HTML evidence. Structural results are Preflight's.
 */
export function InspectorHeadings({ headings, complete, locate, item }: Props) {
  const linked = item?.startsWith('heading:') ? headings[Number(item.slice(8))] : undefined
  const [level, setLevel] = useState<number | undefined>(item?.startsWith('level:') ? Number(item.slice(6)) : undefined)
  const [place, setPlace] = useState<keyof typeof places>(linked?.global ? 'all' : 'content')
  const [visibility, setVisibility] = useState<keyof typeof visibilities>(item === 'visibility:hidden' ? 'hidden' : 'all')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const placed = headings.filter(h => place === 'all' || (place === 'global') === !!h.global)
  const shown = placed.filter(h => (!level || h.level === level) && (visibility === 'all' || state(h) === visibility))
  const lead = headings.find(h => h.level === 1 && !h.global)
  async function show(heading: Heading) {
    const target = locate && headingTarget(headings, heading, locate.locator)
    if (!locate || !target) return setStatus(locateMessages.changed)
    setBusy(true)
    setStatus('Hledání nadpisu na stránce…')
    setStatus(locateMessages[await locateHeading(locate.tabId, locate.url, target)])
    setBusy(false)
  }
  return <div className="space-y-3">
    <p className="text-base font-medium">H1 v obsahu · {lead ? lead.text || (lead.textUnavailable ? 'text nedostupný' : 'prázdný') : complete ? 'žádný' : 'nezjištěno (částečná data)'}</p>
    <div role="group" aria-label="Počty nadpisů podle úrovně · filtr" className="grid grid-cols-3 gap-1 sm:grid-cols-6">
      {[1, 2, 3, 4, 5, 6].map(n => <button key={n} type="button" aria-pressed={level === n} onClick={() => setLevel(level === n ? undefined : n)}
        className="ui-button flex-col py-1.5"><span className="text-xs">H{n}</span><span className="font-semibold tabular-nums">{placed.filter(h => h.level === n).length}</span></button>)}
    </div>
    <p className="text-sm">Celá stránka · {headings.length} · v obsahu · {headings.filter(h => !h.global).length} · globální · {headings.filter(h => h.global).length}
      {headings.some(h => h.hidden || h.srOnly) && ' · skryté · ' + headings.filter(h => h.hidden && !h.srOnly).length + ' · jen pro čtečky · ' + headings.filter(h => h.srOnly).length}
      {!complete && ' · částečná data'}</p>
    <div className="inspector-filters flex flex-wrap items-end gap-2 text-sm">
      <label className="grid gap-1">Umístění
        <select className="ui-field" value={place} onChange={e => setPlace(e.target.value as keyof typeof places)}>
          {Object.entries(places).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
      <label className="grid gap-1">Viditelnost
        <select className="ui-field" value={visibility} onChange={e => setVisibility(e.target.value as keyof typeof visibilities)}>
          {Object.entries(visibilities).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
      {(level || place !== 'content' || visibility !== 'all') && <button className="nav-item underline" onClick={() => { setLevel(undefined); setPlace('content'); setVisibility('all') }}>Zrušit filtry</button>}
    </div>
    {!locate && headings.length > 0 && <p className="text-xs text-muted-foreground">Zvýraznění na stránce a HTML důkaz jsou dostupné jen pro aktuální analýzu otevřené karty v nativním AXO.</p>}
    {status && <p role="status">{status}</p>}
    <p role="status" className="text-xs">Zobrazeno {shown.length} z {headings.length}</p>
    {!shown.length ? <p>{headings.length ? 'Filtrům neodpovídá žádný nadpis.' : complete ? 'Stránka nemá žádné nadpisy.' : 'Nadpisy nejsou v této evidenci úplné.'}</p>
      : <ol aria-label="Hierarchie nadpisů" className="divide-y divide-border">
        {shown.map((heading, i) => {
          const target = locate && headingTarget(headings, heading, locate.locator)
          return <li key={i} className="py-1.5" style={{ paddingInlineStart: (heading.level - 1) * 14 }} data-heading={heading.level}
            data-heading-index={headings.indexOf(heading)}>
            <div className="flex flex-wrap items-baseline gap-x-2">
              <b className="tabular-nums">H{heading.level}</b>
              <span className="min-w-0 [overflow-wrap:anywhere]">{heading.text || (heading.textUnavailable ? 'Text nedostupný (formulář nebo editovatelná oblast)' : 'Prázdný nadpis')}</span>
              <span className="text-xs text-muted-foreground">{heading.textUnavailable ? 'délka nezjištěna' : characters(heading.text) + ' znaků'}
                {' · '}{heading.global ? 'globální' : 'obsah'} · {stateText[state(heading)]}</span>
              {locate && <button className="text-xs underline disabled:opacity-50" disabled={busy}
                aria-label={`Ukázat na stránce H${heading.level} ${heading.text}`} onClick={() => void show(heading)}>Ukázat</button>}
              {locate && <HtmlEvidence key={locate.locator} live={locate} target={target} />}
            </div>
          </li>
        })}
      </ol>}
  </div>
}

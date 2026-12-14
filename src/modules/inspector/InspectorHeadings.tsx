import { useState } from 'react'
import type { PageMetadata } from '../../core/bridge/bridge'
import { headingTarget, locateHeading, locateMessages } from '../xray/locate'
import { headingStructure } from './headingRules'
import { HtmlEvidence } from './HtmlEvidence'

type Props = {
  /** Presented page-content headings; `all` is the complete collected list they were filtered from. */
  headings: PageMetadata['headings']
  all: PageMetadata['headings']
  complete: boolean
  /** Live tab, evidence URL and the read's locator; only for the current analysis of an open tab. */
  locate?: { tabId: number; url: string; locator: string }
}

/** #56: the actual H1–H6 structure in DOM order, structural notices and localization on the live page. */
export function InspectorHeadings({ headings, all, complete, locate }: Props) {
  const { rows, notices, h1 } = headingStructure(headings, all, complete)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  async function show(heading: PageMetadata['headings'][number]) {
    const target = locate && headingTarget(all, heading, locate.locator)
    if (!locate || !target) return setStatus(locateMessages.changed)
    setBusy(true)
    setStatus('Hledání nadpisu na stránce…')
    setStatus(locateMessages[await locateHeading(locate.tabId, locate.url, target)])
    setBusy(false)
  }
  return <>
    <p>Nadpisy · {headings.length} · H1 · {h1}{complete ? '' : ' · částečná data'}</p>
    <ul aria-label="Strukturální upozornění" className="space-y-1">
      {notices.length ? notices.map(n => <li key={n}>⚠ {n}</li>) : <li>Bez strukturálních upozornění.</li>}
    </ul>
    {!locate && headings.length > 0 && <p>Zvýraznění na stránce je dostupné jen pro aktuální analýzu otevřené karty v nativním AXO.</p>}
    {status && <p role="status">{status}</p>}
    <ol aria-label="Hierarchie nadpisů" className="space-y-1">
      {rows.map(({ heading, issues }, i) => <li key={i} className="flex items-start gap-2" style={{ paddingLeft: (heading.level - 1) * 16 }}>
        <span className="font-semibold">H{heading.level}</span>
        <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <span>{heading.text || (heading.textUnavailable ? 'Text nedostupný (formulář nebo editovatelná oblast)' : 'Prázdný nadpis')}</span>
          {issues.length > 0 && <span className="block">⚠ {issues.join(' · ')}</span>}
          {/* #63: the element's real HTML proves its level. */}
          <HtmlEvidence key={locate?.locator} live={locate} target={locate && headingTarget(all, heading, locate.locator)} />
        </div>
        {locate && <button className="underline disabled:opacity-50" disabled={busy}
          aria-label={`Ukázat na stránce H${heading.level} ${heading.text}`} onClick={() => void show(heading)}>Ukázat</button>}
      </li>)}
    </ol>
  </>
}

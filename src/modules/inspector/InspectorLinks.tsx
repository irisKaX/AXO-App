import { useRef, useState } from 'react'
import type { PageMetadata } from '../../core/bridge/bridge'
import { linkMessages, linkTarget, locateHeading, type LiveSource } from '../xray/locate'
import { EvidencePanel } from './HtmlEvidence'
import { LinkTable } from './LinkTable'
import type { LinkRow, LinkData } from './linkAnalysis'

/** #94 I6: every link with CTA classification, and every other button, as facts. AXO never activates them. */
export function InspectorLinks({ data, rows, live, item }: { rows: LinkRow[]; data: LinkData & Pick<PageMetadata, 'controls'>; live?: LiveSource; item?: string }) {
  const [status, setStatus] = useState<{ index: number; text: string }>()
  const request = useRef(0)
  const target = (index: number) => live ? linkTarget(data.linkDetails, index, live.locator) : undefined
  async function show(index: number) {
    const id = ++request.current
    const found = target(index)
    if (!live || !found) return setStatus({ index, text: linkMessages.changed })
    setStatus({ index, text: 'Hledání odkazu na stránce…' })
    const text = linkMessages[await locateHeading(live.tabId, live.url, found)]
    if (request.current === id) setStatus({ index, text })
  }
  // #53: keep availability checks separate until Web Brain provides shared verification.
  return <LinkTable status={status} linkedIndex={item?.startsWith('link:') ? Number(item.slice(5)) : undefined}
      controlIndex={item && /^control:\d+$/.test(item) ? Number(item.slice(8)) : undefined} data={data} rows={rows} controls={data.controls} issue={item?.startsWith('issue:') ? item.slice(6) : undefined}
      unnamed={item === 'control:unnamed'} show={live ? row => void show(row.index) : undefined}
      evidence={row => row.url && row.detail ? <EvidencePanel live={live} target={target(row.index)} /> : <p className="text-xs">HTML důkaz je dostupný jen pro odkazy s cílovou adresou z aktuální analýzy.</p>} />
}

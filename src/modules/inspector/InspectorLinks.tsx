import { linkTarget, type LiveSource } from '../xray/locate'
import { HtmlEvidence, ShowOnPage } from './HtmlEvidence'
import { LinkTable } from './LinkTable'
import { linkRows, type LinkData } from './linkAnalysis'

export function InspectorLinks({ data, live }: { data: LinkData; live?: LiveSource }) {
  // #53: keep availability checks separate until Web Brain provides shared verification.
  return <LinkTable data={data} rows={linkRows(data)} actions={({ url, index, detail, display }) => {
    const target = live && url && detail ? linkTarget(data.linkDetails, index, live.locator) : undefined
    if (!target) return <p>Živý prvek pro zvýraznění a HTML důkaz není k dispozici.</p>
    return <>
      <div className="flex flex-wrap items-center gap-3">
        <ShowOnPage live={live} target={target} label={detail?.anchor || display} />
      </div>
      <HtmlEvidence key={live?.locator} live={live} target={target} />
    </>
  }} />
}

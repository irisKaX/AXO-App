import { linkRows, findings, type LinkData } from '../inspector/linkAnalysis'
import { HtmlEvidence, ShowOnPage } from '../inspector/HtmlEvidence'
import { linkTarget, type LiveSource } from '../xray/locate'

export function Actions({ data, live }: { data: LinkData; live?: LiveSource }) {
  const links = linkRows(data)
  const problems = links.filter(r => r.issues.length)
  return <>
    <p><b>Odkazy · {links.length}</b> · Interní {links.filter(r => r.kind === 'internal').length}
      {' · '}Externí {links.filter(r => r.kind === 'external').length} · Ostatní {data.otherLinks?.length ?? 0}</p>
    <ul className="divide-y divide-border">
      {(problems.length ? problems : links).slice(0,4).map(({ index, detail, display, url, issues }) => {
        const target = live && url && detail ? linkTarget(data.linkDetails, index, live.locator) : undefined
        return <li key={index} className="space-y-1 py-2">
          <p><b>{detail?.anchor || 'Bez doloženého textu'}</b> · {display || 'Cíl nedoložen'}</p>
          <p>{issues.map(i => findings[i]).join(' · ')}</p>
          {target && <div className="flex flex-wrap gap-3">
            <ShowOnPage live={live} target={target} label={detail?.anchor || display} />
            <HtmlEvidence live={live} target={target} />
          </div>}
        </li>
      })}
    </ul>
    <p className="text-xs text-muted-foreground">AXO neaktivuje ovládací prvky. Funkci akcí ověřte ručně.</p>
  </>
}

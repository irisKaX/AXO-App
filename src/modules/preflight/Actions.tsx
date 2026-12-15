import { useState } from 'react'
import type { PageMetadata } from '../../core/bridge/bridge'
import { linkRows, findings, type LinkData } from '../inspector/linkAnalysis'
import { HtmlEvidence, ShowOnPage } from '../inspector/HtmlEvidence'
import { linkTarget, type LiveSource } from '../xray/locate'

export function Actions({ data, live }: { data: LinkData & Pick<PageMetadata,'controls'>; live?: LiveSource }) {
  const links = linkRows(data)
  const [all, expand] = useState(false)
  const controls = data.controls
  const actions = { submit: 'Odeslání formuláře', popup: 'Dialog / nabídka', toggle: 'Přepnutí obsahu', unknown: 'Akce neověřena' }
  const ctas = links.filter(l => l.detail?.cta)
  const problems = links.filter(r => r.issues.length)
  const priority = [...new Set([...problems,...ctas,...links])]
  return <>
    <p>CTA odkazy · {controls ? ctas.length : 'Neověřeno'} · Tlačítka · {controls?.length ?? 'Neověřeno'}</p>
    {!!controls?.length && <ul className="divide-y divide-border">
      {controls.slice(0,all ? controls.length : 3).map((c,i) => <li key={i} className="py-2">
        <b>{c.name || 'Bez doloženého názvu'}</b> · {c.kind} · {actions[c.action]}
        {c.form && (c.form === 'same-origin' ? ' · tentýž web' : ' · jiný web')}
        {c.disabled && ' · neaktivní'}{!c.visible && ' · skryté'}{c.global && ' · globální'}
        {c.cmsId && ' · CMS ' + c.cmsId}
      </li>)}
    </ul>}
    {controls && controls.length > 3 && <button className="ui-button ui-button-sm" aria-expanded={all}
      onClick={() => expand(!all)}>{all ? 'Zkrátit seznam' : 'Všechna tlačítka · ' + controls.length}</button>}
    <p><b>Odkazy · {links.length}</b> · Interní {links.filter(r => r.kind === 'internal').length}
      {' · '}Externí {links.filter(r => r.kind === 'external').length} · Ostatní {data.otherLinks?.length ?? 0}</p>
    <ul className="divide-y divide-border">
      {priority.slice(0,4).map(({ index, detail, display, url, issues }) => {
        const target = live && url && detail ? linkTarget(data.linkDetails, index, live.locator) : undefined
        return <li key={index} className="space-y-1 py-2">
          <p>{detail?.cta && 'CTA · '}<b>{detail?.anchor || 'Bez doloženého textu'}</b> · {display || 'Cíl nedoložen'}</p>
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

import { useState, type ReactNode } from 'react'
import type { PageMetadata } from '../../core/bridge/bridge'
import { linkRows, findings, places, type LinkData } from '../inspector/linkAnalysis'
import { HtmlEvidence, ShowOnPage } from '../inspector/HtmlEvidence'
import { linkTarget, type LiveSource } from '../xray/locate'
import { Filters, Scroll } from './Check'

const actions = { submit: 'Odeslání formuláře', popup: 'Dialog / nabídka', toggle: 'Přepínač obsahu', unknown: 'Akce neověřena' }
type Item = { group: 'Obchodní CTA' | 'Odkazy' | 'Ostatní tlačítka'; text: string; type: string; place: string; target: string
  issues: string[]; global: boolean; hidden: boolean; evidence?: ReactNode }

const groups: Record<string, (i: Item) => boolean> = {
  Obsah: i => !i.global && !i.hidden,
  'Obchodní CTA': i => i.group === 'Obchodní CTA',
  Odkazy: i => i.group === 'Odkazy',
  'Ostatní tlačítka': i => i.group === 'Ostatní tlačítka',
  Problémy: i => i.issues.length > 0,
  Globální: i => i.global,
  Skryté: i => i.hidden,
  Vše: () => true,
}

/**
 * #86: business CTA, links and other buttons as one searchable list in the section. Read from the DOM only;
 * AXO never clicks, submits or follows them.
 */
export function Actions({ data, live }: { data: LinkData & Pick<PageMetadata,'controls'>; live?: LiveSource }) {
  const [group, setGroup] = useState('Obsah')
  const [query, setQuery] = useState('')
  const items: Item[] = [
    ...linkRows(data).map(({ index, detail, display, url, issues }) => {
      const target = live && url && detail ? linkTarget(data.linkDetails, index, live.locator) : undefined
      const action = detail?.action ? actions[detail.action] : detail?.placeholder ? 'Skriptová akce (#) · neověřeno' : ''
      return { group: detail?.cta ? 'Obchodní CTA' as const : 'Odkazy' as const, text: detail?.anchor || 'Bez doloženého textu',
        type: detail?.cta ? 'Odkaz jako tlačítko' : !url ? 'Jiný cíl' : 'Odkaz', place: places[detail?.location ?? 'unknown'],
        target: action || display || 'Cíl nedoložen', issues: issues.map(i => findings[i]), global: !!detail?.global, hidden: false,
        evidence: target && <><ShowOnPage live={live} target={target} label={detail?.anchor || display} /><HtmlEvidence live={live} target={target} /></> }
    }),
    ...(data.controls ?? []).map(c => ({ group: 'Ostatní tlačítka' as const, text: c.name || (c.nameSource === 'withheld' ? 'Text ve formuláři se nečte' : 'Bez doloženého názvu'),
      type: c.kind === 'submit' ? 'Tlačítko formuláře' : c.kind === 'button' ? 'Tlačítko' : 'Prvek s rolí tlačítka', place: c.global ? 'Globální prvek' : 'Obsah',
      target: actions[c.action] + (c.form ? c.form === 'same-origin' ? ' · tentýž web' : ' · jiný web' : '') + (c.cmsId ? ' · CMS ' + c.cmsId : ''),
      issues: !c.name && c.nameSource === 'none' && c.visible && !c.disabled ? ['Bez doloženého názvu'] : [],
      global: !!c.global, hidden: !c.visible || !!c.disabled })),
  ]
  const counts = Object.fromEntries(Object.entries(groups).map(([key,match]) => [key, items.filter(match).length]))
  const q = query.trim().toLowerCase()
  const shown = items.filter(groups[group]).filter(i => !q || [i.text, i.target, i.type].some(v => v.toLowerCase().includes(q)))
    .sort((a,b) => Number(b.issues.length > 0) - Number(a.issues.length > 0))
  return <>
    <p>Obchodní CTA · {counts['Obchodní CTA']} · Odkazy · {counts.Odkazy} · Ostatní tlačítka · {data.controls ? counts['Ostatní tlačítka'] : 'Neověřeno'}</p>
    <Filters label="CTA a odkazy" value={group} counts={counts} onChange={setGroup} />
    <input type="search" className="ui-field w-full" aria-label="Hledat v CTA a odkazech" placeholder="Text, cíl nebo typ"
      value={query} onChange={e => setQuery(e.target.value)} />
    {shown.length ? <Scroll label="Seznam CTA a odkazů">
      <ul className="divide-y divide-border px-2">
        {shown.map((item,i) => <li key={i} className="space-y-0.5 py-2">
          <p><b>{item.text}</b> · {item.type}</p>
          <p className="text-xs text-muted-foreground">{item.place} · {item.target}{item.hidden && ' · skryté nebo neaktivní'}</p>
          {item.issues.length > 0 && <p className="text-xs font-medium">{item.issues.join(' · ')}</p>}
          {item.evidence && <div className="flex flex-wrap gap-x-3 text-xs">{item.evidence}</div>}
        </li>)}
      </ul>
    </Scroll> : <p>Žádný prvek v tomto výběru.</p>}
    <p className="text-xs text-muted-foreground">AXO prvky jen čte a neaktivuje. Obchodní CTA je odkaz se stylem nebo rolí tlačítka. Funkci akcí ověřte ručně.</p>
  </>
}

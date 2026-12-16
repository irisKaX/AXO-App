import { useState } from 'react'
import type { PageMetadata } from '../../core/bridge/bridge'
import { linkRows, findings, places, type LinkData, type LinkRow } from '../inspector/linkAnalysis'
import { HtmlEvidence, ShowOnPage } from '../inspector/HtmlEvidence'
import { linkTarget, type LiveSource } from '../xray/locate'
import { ScrollList } from './ProfileCard'

type Control = NonNullable<PageMetadata['controls']>[number]
export type Item = { group: 'cta' | 'link' | 'control'; name: string; type: string; place: string; target: string; issues: string[]; global: boolean;
  hidden: boolean; link?: LinkRow; search: string }

const groups = { all: 'Vše', cta: 'Obchodní CTA', link: 'Odkazy', control: 'Ostatní tlačítka', problem: 'Problémy' } as const
const actions = { submit: 'Odeslání formuláře', popup: 'Dialog / nabídka', toggle: 'Přepnutí obsahu', unknown: 'Akce neověřena' }
const linkActions = { popup: 'Dialog / nabídka (skript)', toggle: 'Přepnutí obsahu (skript)' }

function fromLink(row: LinkRow): Item {
  const { detail, display, issues, kind } = row
  const name = detail?.anchor || (detail ? 'Bez doloženého textu' : 'Text nedostupný')
  const target = detail?.action ? linkActions[detail.action] : display || 'Cíl nedoložen'
  return { group: detail?.cta ? 'cta' : 'link', name, link: row, global: detail?.global === true, hidden: false,
    // F6: CTA only as documented by markup (button role or class); no business meaning is inferred.
    type: (detail?.cta ? 'CTA odkaz' : 'Odkaz') + ' · ' + (kind === 'internal' ? 'interní' : kind === 'external' ? 'externí' : 'ostatní'),
    place: places[row.location], target, issues: issues.map(i => findings[i]),
    search: [name, display, detail?.cmsId].filter(Boolean).join(' ').toLowerCase() }
}

export function fromControl(control: Control): Item {
  const name = control.name || 'Bez doloženého názvu'
  const issues = !control.name && control.nameSource !== 'withheld' && !control.disabled && control.visible ? ['Bez doloženého názvu'] : []
  return { group: 'control', name, global: !!control.global, hidden: !control.visible, issues,
    type: 'Tlačítko · ' + control.kind + (control.disabled ? ' · neaktivní' : ''),
    place: control.global ? 'Globální prvek' : 'Obsah',
    target: actions[control.action] + (control.form ? control.form === 'same-origin' ? ' · tentýž web' : ' · jiný web' : ''),
    search: [name, control.cmsId].filter(Boolean).join(' ').toLowerCase() }
}

/**
 * #86: one register of business CTA, links and other buttons with search and statistics as filters.
 * The main content is shown by default; global and hidden elements are one choice away. AXO never activates them.
 */
export function Actions({ data, live }: { data: LinkData & Pick<PageMetadata,'controls'>; live?: LiveSource }) {
  const [everywhere, setEverywhere] = useState(false)
  const [query, setQuery] = useState('')
  const links = linkRows(data)
  const items = [...links.map(fromLink), ...(data.controls ?? []).map(fromControl)]
  // #94 P5: problems first; the complete register of links and buttons is in Page Inspector.
  const [group, setGroup] = useState<keyof typeof groups>(() => items.some(i => i.issues.length && !i.global && !i.hidden) ? 'problem' : 'all')
  const scoped = items.filter(i => everywhere || (!i.global && !i.hidden))
  const count = (g: keyof typeof groups) => scoped.filter(i => g === 'all' || (g === 'problem' ? i.issues.length > 0 : i.group === g)).length
  const q = query.trim().toLowerCase()
  const shown = scoped.filter(i => (group === 'all' || (group === 'problem' ? i.issues.length > 0 : i.group === group)) && (!q || i.search.includes(q)))
    .sort((a,b) => Number(b.issues.length > 0) - Number(a.issues.length > 0))
  return <>
    <div role="group" aria-label="Statistiky a filtr prvků" className="flex flex-wrap gap-1">
      {(Object.keys(groups) as (keyof typeof groups)[]).map(g => <button key={g} type="button" className="ui-button ui-button-sm"
        aria-pressed={group === g} onClick={() => setGroup(g)}>{groups[g]} · {g === 'control' && !data.controls ? 'Neověřeno' : count(g)}</button>)}
    </div>
    <div className="flex flex-wrap items-end gap-3">
      <label className="grid min-w-0 grow gap-1">Hledat
        <input type="search" className="ui-field" placeholder="Text, cíl, CMS ID" value={query} onChange={e => setQuery(e.target.value)} />
      </label>
      <label><input type="checkbox" checked={everywhere} onChange={e => setEverywhere(e.target.checked)} /> Včetně globálních a skrytých prvků</label>
    </div>
    <p role="status" className="text-xs">Zobrazeno {shown.length} z {items.length} · {everywhere ? 'celá stránka' : 'hlavní obsah'}
      {' · '}Odkazy interní {links.filter(r => r.kind === 'internal').length} · externí {links.filter(r => r.kind === 'external').length} · ostatní {data.otherLinks?.length ?? 0}</p>
    {!shown.length ? <p>Filtru neodpovídá žádný prvek.</p> : <ScrollList label="Evidence CTA, odkazů a tlačítek">
      <ul className="divide-y divide-border">
        {shown.map((item,i) => {
          const row = item.link
          const target = live && row?.url && row.detail ? linkTarget(data.linkDetails, row.index, live.locator) : undefined
          return <li key={i} className="space-y-0.5 py-2" data-item={item.group}>
            <p><b>{item.name}</b> · {item.type}</p>
            <p className="text-muted-foreground">{item.place} · {item.target}</p>
            <p className={item.issues.length ? 'font-medium' : 'text-xs'}>{item.issues.length ? item.issues.join(' · ') : 'Bez nálezu'}</p>
            {target && <div className="flex flex-wrap gap-3 text-xs">
              <ShowOnPage live={live} target={target} label={row?.detail?.anchor || row?.display || item.name} />
              <HtmlEvidence live={live} target={target} />
            </div>}
          </li>
        })}
      </ul>
    </ScrollList>}
    <p className="text-xs text-muted-foreground">CTA označuje odkaz s rolí nebo třídou tlačítka podle značek stránky, ne obchodní význam.
      AXO neaktivuje ovládací prvky ani neodesílá formuláře. Funkci akcí ověřte ručně.</p>
  </>
}

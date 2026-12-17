import { useState } from 'react'
import type { PageMetadata } from '../../core/bridge/bridge'
import { linkRows, findings, places, type LinkData, type LinkRow } from '../inspector/linkAnalysis'
import { HtmlEvidence, ShowOnPage } from '../inspector/HtmlEvidence'
import { linkTarget, type LiveSource } from '../xray/locate'
import { ScrollList } from './ProfileCard'

type Control = NonNullable<PageMetadata['controls']>[number]
export type Item = { group: 'cta' | 'link' | 'control'; name: string; type: string; place: string; target: string; issues: string[]; global: boolean;
  hidden: boolean; link?: LinkRow; search: string }

const groups = { all: 'Vše s nálezem', cta: 'Obchodní CTA', link: 'Odkazy', control: 'Ostatní tlačítka' } as const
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
 * #86: CTA, links and other buttons with search and statistics as filters. #94 P5: Preflight lists only the elements
 * with a finding; the complete register is in Page Inspector. The main content is shown by default; global and hidden
 * elements are one choice away. AXO never activates them.
 */
export function Actions({ data, live }: { data: LinkData & Pick<PageMetadata,'controls'>; live?: LiveSource }) {
  const [everywhere, setEverywhere] = useState(false)
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState<keyof typeof groups>('all')
  const links = linkRows(data)
  const items = [...links.map(fromLink), ...(data.controls ?? []).map(fromControl)]
  const affected = items.filter(i => i.issues.length > 0)
  const scoped = affected.filter(i => everywhere || (!i.global && !i.hidden))
  const count = (g: keyof typeof groups) => scoped.filter(i => g === 'all' || i.group === g).length
  const q = query.trim().toLowerCase()
  const shown = scoped.filter(i => (group === 'all' || i.group === group) && (!q || i.search.includes(q)))
  return <>
    <p data-affected-items={affected.length}>Prvky s nálezem · {affected.length} z {items.length}
      <span className="text-muted-foreground"> · prvky bez nálezu se nezobrazují; úplný seznam odkazů a tlačítek je v Page Inspectoru.</span></p>
    {affected.length > 0 && <>
      <div role="group" aria-label="Prvky s nálezem · filtr" className="flex flex-wrap gap-1">
        {(Object.keys(groups) as (keyof typeof groups)[]).map(g => <button key={g} type="button" className="ui-button ui-button-sm"
          aria-pressed={group === g} onClick={() => setGroup(g)}>{groups[g]} · {g === 'control' && !data.controls ? 'Neověřeno' : count(g)}</button>)}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid min-w-0 grow gap-1">Hledat
          <input type="search" className="ui-field" placeholder="Text, cíl, CMS ID" value={query} onChange={e => setQuery(e.target.value)} />
        </label>
        <label><input type="checkbox" checked={everywhere} onChange={e => setEverywhere(e.target.checked)} /> Včetně globálních a skrytých prvků</label>
      </div>
      <p role="status" className="text-xs">Zobrazeno {shown.length} z {affected.length} · {everywhere ? 'celá stránka' : 'hlavní obsah'}</p>
    </>}
    {!affected.length ? <p>Žádný odkaz ani tlačítko nemá nález.</p> : !shown.length ? <p>Filtru neodpovídá žádný prvek.</p> : <ScrollList label="CTA, odkazy a tlačítka s nálezem">
      <ul className="divide-y divide-border">
        {shown.map((item,i) => {
          const row = item.link
          const target = live && row?.url && row.detail ? linkTarget(data.linkDetails, row.index, live.locator) : undefined
          return <li key={i} className="space-y-0.5 py-2" data-item={item.group}>
            <p><b>{item.name}</b> · {item.type}</p>
            <p className="text-muted-foreground">{item.place} · {item.target}</p>
            <p className="font-medium">{item.issues.join(' · ')}</p>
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

import { Fragment, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronRight, Code2, Copy, Crosshair, ExternalLink, FilterX, Layers, Search } from 'lucide-react'
import type { PageMetadata } from '../../core/bridge/bridge'
import { fromControl } from '../preflight/Actions'
import { CopyIcon } from './InspectorMetadata'
import { Segmented } from './InspectorHeadings'
import { useSectionSummary } from './summary'
import { filterRows, findings, localFindings, initial, places, properties, type LinkData, type LinkRow } from './linkAnalysis'

const kinds = { all: 'Všechny odkazy', internal: 'Interní', external: 'Externí', cta: 'CTA' }
const typeOf = (row: LinkRow) => !row.url ? 'Bez cíle' : row.detail?.cta ? 'CTA' : row.anchor ? 'Kotva' : row.kind === 'internal' ? 'Interní' : 'Externí'
const openable = (url: string) => /^https?:/i.test(url)

/**
 * #94 I6 Basic UI: links and CTA as one table (text over URL, type, place, icon actions). Content of the page by default,
 * the whole page one choice away; identical targets can be grouped (× N) with their occurrences underneath. Buttons
 * without a target URL follow in the same search and scope. AXO never activates links or buttons.
 */
export function LinkTable({ rows, data, controls, show, evidence, linkedIndex, controlIndex, issue: requested, unnamed: unnamedRequested }: {
  rows: LinkRow[]
  data: LinkData
  controls?: PageMetadata['controls']
  /** Highlight the live occurrence; undefined without a live tab. */
  show?: (row: LinkRow) => void
  /** The HTML evidence panel of one occurrence. */
  evidence: (row: LinkRow) => ReactNode
  /** #94 P3: the property filter a Preflight finding opens; it reaches global and hidden rows. */
  issue?: string
  linkedIndex?: number
  controlIndex?: number
  unnamed?: boolean
}) {
  const linked = !!requested && requested in localFindings
  const start = { ...initial, scope: linked || unnamedRequested || linkedIndex !== undefined || controlIndex !== undefined ? 'all' as const : 'content' as const, ...(linked ? { issue: requested } : {}) }
  const [limit, setLimit] = useState(() => Math.max(100, 1 + rows.findIndex(row => row.index === linkedIndex)))
  const [filters, set] = useState(start)
  const [grouped, setGrouped] = useState(false)
  const [opened, setOpened] = useState(new Set<string>())
  const [open, setOpen] = useState(linkedIndex)
  const [unnamed, setUnnamed] = useState(!!unnamedRequested)
  function change(patch: Partial<typeof initial>) {
    set({ ...filters, ...patch })
    setLimit(100)
    setOpen(undefined)
  }
  const scoped = filterRows(rows, { ...initial, scope: filters.scope })
  const matches = filterRows(scoped, { ...filters, unique: false })
  const visible = filters.unique ? filterRows(matches, { ...initial, unique: true }) : matches
  const unknown = matches.filter(row => row.url && !row.targetKey).length
  const count = (kind: string) => scoped.filter(row => kind === 'cta' ? row.detail?.cta : row.kind === kind).length
  const unique = new Set(scoped.flatMap(row => row.targetKey ? [row.targetKey] : [])).size
  const { kind, place, issue, query, scope } = filters
  const empty = data.diagnostics?.emptyLinks
  const reset = { ...initial, scope }
  const filtered = JSON.stringify({ ...filters, scope: 'all' }) !== JSON.stringify(initial)
  // Never collapse distinct occurrences on the basis of redacted text.
  const groups: LinkRow[][] = []
  if (grouped) {
    const byTarget = new Map<string, LinkRow[]>()
    for (const row of visible) {
      if (!row.targetKey) { groups.push([row]); continue }
      const group = byTarget.get(row.targetKey)
      if (group) group.push(row); else { const next = [row]; byTarget.set(row.targetKey, next); groups.push(next) }
    }
  } else groups.push(...visible.map(row => [row]))
  const items = (controls ?? []).map((control, index) => ({ ...fromControl(control), index }))
  const needle = query.trim().toLowerCase()
  const buttons = items.filter(i => (scope === 'all' || (!i.global && !i.hidden)) && (!unnamed || i.issues.length > 0) && (!needle || i.search.includes(needle)))
  useSectionSummary(`Výskyty · ${scoped.length} ${scope === 'content' ? 'v obsahu z ' + rows.length + ' na celé stránce' : 'na celé stránce'}` + (grouped ? ' · seskupeno' : ''))

  const actions = (row: LinkRow, single: boolean) => {
    const label = row.detail?.anchor || row.display || 'odkaz bez cíle'
    return <span className="row-actions">
      {single && <button type="button" className="icon-button" disabled={!show || !row.detail || !row.url}
        title={show && row.detail && row.url ? 'Ukázat na stránce' : 'Ukázat na stránce · jen pro aktuální analýzu otevřené karty'}
        aria-label={'Ukázat na stránce ' + label} onClick={() => show?.(row)}><Crosshair className="size-4" aria-hidden /></button>}
      {row.url ? <CopyIcon label={'URL ' + label} value={row.display} />
        : <button type="button" className="icon-button" disabled title="Kopírovat URL · odkaz nemá cílovou URL" aria-label={'Kopírovat URL ' + label}><Copy className="size-4" aria-hidden /></button>}
      <button type="button" className="icon-button" disabled={!openable(row.url)}
        title={openable(row.url) ? 'Otevřít v nové kartě' : 'Otevřít v nové kartě · odkaz nemá webovou cílovou URL'}
        aria-label={'Otevřít v nové kartě ' + label} onClick={() => window.open(row.url, '_blank', 'noopener')}><ExternalLink className="size-4" aria-hidden /></button>
      {single && <button type="button" className="icon-button" aria-expanded={open === row.index} aria-pressed={open === row.index} title="HTML důkaz" aria-label={'HTML důkaz ' + label}
        onClick={() => setOpen(open === row.index ? undefined : row.index)}><Code2 className="size-4" aria-hidden /></button>}
    </span>
  }
  const detailRow = (row: LinkRow) => open === row.index && <tr><td colSpan={4} className="link-detail">
    <dl className="link-facts">
      <div className="min-w-0 grow"><dt>Cílová URL</dt><dd className="font-mono [overflow-wrap:anywhere]">{row.display || 'Bez cílové URL'}</dd></div>
      {row.detail?.cmsId && <div><dt>CMS ID</dt><dd className="font-mono">{row.detail.cmsId}</dd></div>}
      <div><dt>rel</dt><dd className="font-mono">{row.detail ? row.detail.rel || 'neuveden' : 'nezjištěn'}</dd></div>
      <div><dt>target</dt><dd className="font-mono">{row.detail ? row.detail.target || 'neuveden' : 'nezjištěn'}</dd></div>
      <div><dt>Výskyt</dt><dd>č. {row.position + 1} · {row.detail ? row.detail.global ? 'globální prvek' : 'obsah stránky' : 'nezjištěno'}</dd></div>
      {row.detail?.action && <div><dt>Akce</dt><dd>{row.detail.action === 'popup' ? 'dialog / nabídka (skript)' : 'přepnutí obsahu (skript)'}</dd></div>}
    </dl>
    {evidence(row)}
  </td></tr>
  const cells = (row: LinkRow, extra?: ReactNode) => <>
    <td className="py-2 pe-3">
      <span className="flex min-w-0 items-center gap-2"><span className="truncate font-medium">{row.detail?.anchor || (row.detail ? 'Bez textu' : 'Text nedostupný')}</span>{extra}</span>
      <span className="block truncate font-mono text-xs text-muted-foreground" title={row.display}>{row.display || 'Bez cílové URL'}</span>
      {row.issues.length > 0 && <span className="block text-xs">{row.issues.map(id => findings[id]).join(' · ')}</span>}
    </td>
    <td className="py-2"><span className="type-badge">{typeOf(row)}</span></td>
    <td className="py-2 text-muted-foreground">{places[row.location]}</td>
  </>

  return <section aria-label="Analýza odkazů" className="min-w-0 space-y-3 text-sm">
    <div className="inspector-filters space-y-3">
      <div role="group" aria-label="Počty odkazů · filtr" className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
        {Object.entries(kinds).map(([id, title]) => <button key={id} type="button" className="stat-filter"
          aria-pressed={id === 'all' ? kind === 'all' && !filters.unique : kind === id} onClick={() => change({ kind: kind === id ? 'all' : id, unique: false })}>
          <span>{title}</span><b>{id === 'all' ? scoped.length : count(id)}</b></button>)}
        <button type="button" className="stat-filter" aria-pressed={filters.unique} onClick={() => change({ unique: !filters.unique })}>
          <span>Unikátní URL</span><b>{unique}</b></button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="search-field"><Search className="size-4" aria-hidden />
          <input type="search" className="ui-field" placeholder="Text, URL nebo CMS ID…" aria-label="Hledat v odkazech" value={query}
            onChange={event => change({ query: event.target.value })} /></label>
        <Segmented label="Rozsah" value={scope} options={{ content: 'Obsah stránky', all: 'Celá stránka' }} onChange={value => change({ scope: value })} />
        <select className="ui-field ui-select" aria-label="Umístění" value={place} onChange={event => change({ place: event.target.value })}>
          <option value="all">Umístění: Vše</option>
          {Object.entries(places).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        <select className="ui-field ui-select" aria-label="Vlastnosti" value={issue} onChange={event => change({ issue: event.target.value })}>
          <option value="all">Vlastnosti: Vše</option><option value="any">S některým nálezem</option>
          {Object.entries({ ...properties, ...localFindings }).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        <span className="ms-auto flex gap-2">
          <button type="button" className={'ui-button ui-button-sm' + (grouped ? ' ui-button-primary' : '')} aria-pressed={grouped}
            onClick={() => { setGrouped(!grouped); setOpened(new Set()); setOpen(undefined) }}><Layers className="size-4" aria-hidden />Seskupit shodné</button>
          <button type="button" className="icon-button" disabled={!filtered} title="Zrušit filtry" aria-label="Zrušit filtry"
            onClick={() => change(reset)}><FilterX className="size-4" aria-hidden /></button>
        </span>
      </div>
    </div>
    {!data.otherLinks && !!empty && <p className="text-xs text-muted-foreground">Prázdné href mimo tabulku · {empty}</p>}
    {!data.linkDetails && <p>Text a atributy odkazů nejsou v této evidenci dostupné.</p>}
    <p role="status" className="text-xs text-muted-foreground" {...(linked && issue === requested ? { 'data-item': 'issue:' + requested } : {})}>
      {(filtered || grouped) && `Filtr · ${matches.length} z ${scoped.length} výskytů · `}
      {`Zobrazeno ${Math.min(limit, groups.length)} z ${filters.unique ? unique : grouped ? groups.length : scoped.length} ${filters.unique ? 'URL · první odpovídající výskyt' : grouped ? 'skupin' : 'výskytů'}`}
      {unknown > 0 && ` · Výskyty bez rozlišitelné URL · ${unknown} (mimo unikátní URL)`}</p>
    {!visible.length ? <p>{rows.length ? 'Filtrům neodpovídá žádný odkaz.' : 'V evidenci nejsou odkazy.'}</p> :
      <div>
        <table className="link-table" aria-label="Odkazy">
          <thead><tr><th>Text odkazu a cílová URL</th><th className="w-28">Typ</th><th className="w-36">Umístění</th><th className="w-40 text-right">Akce</th></tr></thead>
          <tbody>{groups.slice(0, limit).map(group => {
            const [row] = group
            if (group.length === 1) return <Fragment key={row.index}>
              <tr data-link-index={row.index} data-item={'link:' + row.index}>{cells(row)}<td className="py-2">{actions(row, true)}</td></tr>
              {detailRow(row)}
            </Fragment>
            const expanded = opened.has(row.display)
            const toggle = () => { const next = new Set(opened); if (expanded) next.delete(row.display); else next.add(row.display); setOpened(next) }
            return <Fragment key={row.index}>
              <tr data-link-group={group.length} className={expanded ? 'link-group-open' : ''}>
                {cells(row, <span className="count-badge">× {group.length}</span>)}
                <td className="py-2"><span className="flex items-center justify-end gap-1">
                  {actions(row, false)}
                  <button type="button" className="icon-button" aria-expanded={expanded} aria-label={(expanded ? 'Sbalit výskyty ' : 'Rozbalit výskyty ') + row.display}
                    onClick={toggle}>{expanded ? <ChevronDown className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}</button>
                </span></td>
              </tr>
              {expanded && group.map((occurrence, n) => <Fragment key={occurrence.index}>
                <tr className="link-occurrence" data-link-index={occurrence.index}>
                  <td className="py-1.5 ps-4"><span className="flex min-w-0 items-center gap-2"><span className="font-mono text-xs text-muted-foreground">#{n + 1}</span>
                    <span className="truncate">{occurrence.detail?.anchor || 'Bez textu'}</span></span>
                    {occurrence.issues.length > 0 && <span className="block text-xs">{occurrence.issues.map(id => findings[id]).join(' · ')}</span>}</td>
                  <td className="py-1.5 text-xs">{typeOf(occurrence)}</td>
                  <td className="py-1.5 text-muted-foreground">{places[occurrence.location]}</td>
                  <td className="py-1.5">{actions(occurrence, true)}</td>
                </tr>
                {detailRow(occurrence)}
              </Fragment>)}
            </Fragment>
          })}</tbody>
        </table>
        {limit < groups.length && <button className="ui-button my-2" onClick={() => setLimit(limit + 100)}>
          Zobrazit další odkazy · zbývá {groups.length - limit}
        </button>}
      </div>}
    <section aria-label="Ostatní tlačítka" className="space-y-2 pt-2">
      <h3 className="flex flex-wrap items-center gap-3 font-semibold">Tlačítka bez cílové URL · {controls ? items.length : '—'}
        {controls && <label className="text-xs font-normal"><input type="checkbox" checked={unnamed} onChange={e => setUnnamed(e.target.checked)} /> Jen bez doloženého názvu</label>}</h3>
      {!controls ? <p>Tlačítka nejsou v této evidenci dostupná. Spusťte analýzu otevřené stránky.</p> : <>
        <p role="status" className="text-xs text-muted-foreground" {...(unnamedRequested && unnamed ? { 'data-item': 'control:unnamed', tabIndex: -1 } : {})}>
          Zobrazeno {buttons.length} z {items.length} · {scope === 'all' ? 'celá stránka' : 'obsah stránky, viditelné'}{unnamed ? ' · jen bez doloženého názvu' : ''}{needle ? ' · podle hledání' : ''}</p>
        {buttons.length > 0 && <table className="link-table" aria-label="Tlačítka">
          <tbody>{buttons.map((item, i) => <tr key={i} data-control="" data-item={'control:' + item.index}>
            <td className="py-2 pe-3"><span className="block truncate font-medium">{item.name}</span>
              <span className="block font-mono text-xs text-muted-foreground">Bez cílové URL ({item.target})</span>
              {(item.hidden || item.issues.length > 0) && <span className="block text-xs">{[item.hidden && 'Skryté', ...item.issues].filter(Boolean).join(' · ')}</span>}</td>
            <td className="w-28 py-2"><span className="type-badge">Tlačítko</span></td>
            <td className="w-36 py-2 text-muted-foreground">{item.place}</td>
            <td className="w-40 py-2 text-right text-xs text-muted-foreground">{item.type.replace('Tlačítko · ', '')}</td>
          </tr>)}</tbody>
        </table>}
        <p className="text-xs text-muted-foreground">AXO neaktivuje odkazy ani tlačítka a neodesílá formuláře. CTA označuje roli nebo třídu tlačítka podle značek stránky, ne obchodní význam. Adresy jsou zobrazeny maskované.</p>
      </>}
    </section>
  </section>
}

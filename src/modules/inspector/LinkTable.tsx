import { Fragment, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUpRight, CircleAlert, Fingerprint, Link2, MousePointerClick, Network, type LucideIcon } from 'lucide-react'
import './relationships.css'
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

const icons: Record<string, LucideIcon> = { all: Link2, internal: Network, external: ArrowUpRight, cta: MousePointerClick }

// The arc is a share of the current scope. CTA and distinct URLs overlap with the other categories.
export function RelationStat({ icon: Icon, label, active, count, total, onClick, id }: {
  icon: LucideIcon; label: string; active: boolean; count: number; total: number; onClick: () => void; id: string
}) {
  const ratio = total ? count / total : 0
  return <button type="button" className="stat-filter" data-stat={id} aria-pressed={active} onClick={onClick}
    data-tip={total ? `${label} · ${count} z ${total} (${Math.round(ratio * 100)} %)` : label}>
    <span className="pi-share" aria-hidden="true">
      <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden>
        <circle cx="20" cy="20" r="18" opacity=".16" />
        <circle cx="20" cy="20" r="18" pathLength="1" strokeDasharray="1" strokeDashoffset={1 - ratio} transform="rotate(-90 20 20)" />
      </svg>
      <Icon size={16} aria-hidden />
    </span>
    <span>{label}</span><b>{count}</b>
  </button>
}

/**
 * #94 I6 Basic UI: links and CTA as one table (text over URL, type, place, icon actions). Content of the page by default,
 * the whole page one choice away; identical targets can be grouped (× N) with their occurrences underneath. Buttons
 * without a target URL follow in the same search and scope. AXO never activates links or buttons.
 */
export function LinkTable({ rows, data, controls, show, evidence, status, linkedIndex, controlIndex, issue: requested, unnamed: unnamedRequested }: {
  rows: LinkRow[]
  data: LinkData
  controls?: PageMetadata['controls']
  /** Highlight the live occurrence; undefined without a live tab. */
  show?: (row: LinkRow) => void
  /** The HTML evidence panel of one occurrence. */
  evidence: (row: LinkRow) => ReactNode
  /** #94 P3: the property filter a Preflight finding opens; it reaches global and hidden rows. */
  issue?: string
  status?: { index: number; text: string }
  linkedIndex?: number
  controlIndex?: number
  unnamed?: boolean
}) {
  const linked = !!requested && (requested === 'any' || Object.hasOwn(localFindings, requested))
  const start = { ...initial, scope: linked || unnamedRequested || linkedIndex !== undefined || controlIndex !== undefined ? 'all' as const : 'content' as const, ...(linked ? { issue: requested } : {}) }
  const [limit, setLimit] = useState(() => Math.max(100, 1 + rows.findIndex(row => row.index === linkedIndex)))
  const [filters, set] = useState(start)
  const [grouped, setGrouped] = useState(false)
  const [opened, setOpened] = useState(new Set<string>())
  const [open, setOpen] = useState(linkedIndex)
  const buttonList = useRef<HTMLElement>(null)
  const [unnamed, setUnnamed] = useState(!!unnamedRequested)
  function change(patch: Partial<typeof initial>) {
    buttonList.current?.closest('[data-inspector-scroll]')?.scrollTo(0, 0)
    if (patch.unique) setGrouped(false)
    set({ ...filters, ...patch })
    setLimit(100)
    setOpen(undefined)
  }
  const scoped = useMemo(() => filterRows(rows, { ...initial, scope: filters.scope }), [rows, filters.scope])
  const flagged = scoped.filter(row => row.issues.length).length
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
  } else for (const row of visible) groups.push([row])
  const items = useMemo(() => (controls ?? []).map((control, index) => ({ ...fromControl(control), index })), [controls])
  const needle = query.trim().toLowerCase()
  const buttons = items.filter(i => (scope === 'all' || (!i.global && !i.hidden)) && (!unnamed || i.issues.length > 0) && (!needle || i.search.includes(needle)))
  useSectionSummary(`Výskyty · ${scoped.length} ${scope === 'content' ? 'v obsahu z ' + rows.length + ' na celé stránce' : 'na celé stránce'}` + (grouped ? ' · seskupeno' : ''))

  const actions = (row: LinkRow, single: boolean) => {
    const label = row.detail?.anchor || row.display || 'odkaz bez cíle'
    return <span className="row-actions">
      {single && <button type="button" className="icon-button" disabled={!show || !row.detail || !row.url}
        data-tip={show && row.detail && row.url ? 'Ukázat na stránce' : 'Ukázat na stránce · jen pro aktuální analýzu otevřené karty'}
        aria-label={'Ukázat na stránce ' + label} onClick={() => show?.(row)}><Crosshair className="size-4" aria-hidden /></button>}
      {row.url ? <CopyIcon label={'URL ' + label} value={row.display} />
        : <button type="button" className="icon-button" disabled data-tip="Kopírovat URL · odkaz nemá cílovou URL" aria-label={'Kopírovat URL ' + label}><Copy className="size-4" aria-hidden /></button>}
      <button type="button" className="icon-button" disabled={!openable(row.url)}
        data-tip={openable(row.url) ? 'Otevřít v nové kartě' : 'Otevřít v nové kartě · odkaz nemá webovou cílovou URL'}
        aria-label={'Otevřít v nové kartě ' + label} onClick={() => window.open(row.url, '_blank', 'noopener')}><ExternalLink className="size-4" aria-hidden /></button>
      {single && <button type="button" className="icon-button" aria-expanded={open === row.index} aria-pressed={open === row.index} data-tip="HTML důkaz" aria-label={'HTML důkaz ' + label}
        onClick={() => setOpen(open === row.index ? undefined : row.index)}><Code2 className="size-4" aria-hidden /></button>}
    </span>
  }
  const detailRow = (row: LinkRow) => open === row.index && <tr><td colSpan={4} className="link-detail">
    <dl className="link-facts">
      {row.detail?.anchor && <div><dt>Text odkazu</dt><dd>{row.detail.anchor}</dd></div>}
      <div className="min-w-0 grow"><dt>Cílová URL</dt><dd className="font-mono [overflow-wrap:anywhere]">{row.display || 'Bez cílové URL'}</dd></div>
      {row.detail?.cmsId && <div><dt>CMS ID</dt><dd className="font-mono">{row.detail.cmsId}</dd></div>}
      <div><dt>rel</dt><dd className="font-mono">{row.detail ? row.detail.rel || 'neuveden' : 'nezjištěn'}</dd></div>
      <div><dt>target</dt><dd className="font-mono">{row.detail ? row.detail.target || 'neuveden' : 'nezjištěn'}</dd></div>
      <div><dt>Výskyt</dt><dd>č. {row.position + 1} · {row.detail ? row.detail.global ? 'globální prvek' : 'obsah stránky' : 'nezjištěno'}</dd></div>
      {row.detail?.action && <div><dt>Akce</dt><dd>{row.detail.action === 'popup' ? 'dialog / nabídka (skript)' : 'přepnutí obsahu (skript)'}</dd></div>}
    </dl>
    {evidence(row)}
  </td></tr>
  const feedback = (row: LinkRow) => status?.index === row.index && <p className="pi-feedback" role="status">{status.text}</p>
  const cells = (row: LinkRow, extra?: ReactNode) => <>
    <td className="py-2 pe-3">
      <span className="flex min-w-0 items-center gap-2"><span className="truncate font-medium" title={row.detail?.anchor}>{row.detail?.anchor || (row.detail ? 'Bez textu' : 'Text nedostupný')}</span>{extra}</span>
      <span className="block truncate font-mono text-xs text-muted-foreground" title={row.display}>{row.display || 'Bez cílové URL'}</span>
      {row.issues.length > 0 && <span className="pi-link-finding"><CircleAlert size={13} aria-hidden />{row.issues.map(id => findings[id]).join(' · ')}</span>}
      {feedback(row)}
    </td>
    <td className="py-2"><span className="type-badge" data-kind={row.detail?.cta ? "cta" : row.kind}>{typeOf(row)}</span></td>
    <td className="py-2 text-muted-foreground">{places[row.location]}</td>
  </>

  return <section aria-label="Analýza odkazů" className="pi-relations pi-links">
    <div className="inspector-filters">
      <div role="group" aria-label="Počty odkazů · filtr" className="pi-rel-stats">
        {Object.entries(kinds).map(([id, title]) => <RelationStat key={id} id={id} icon={icons[id]} label={title}
          active={id === 'all' ? kind === 'all' && !filters.unique : kind === id}
          count={id === 'all' ? scoped.length : count(id)} total={scoped.length}
          onClick={() => change({ kind: kind === id ? 'all' : id, unique: false })} />)}
        <RelationStat id="unique" icon={Fingerprint} label="Unikátní URL" active={filters.unique}
          count={unique} total={scoped.length} onClick={() => change({ unique: !filters.unique })} />
      </div>
      <div className="pi-rel-tools">
        <label className="search-field"><Search className="size-4" aria-hidden />
          <input type="search" className="ui-field" placeholder="Text, URL, ID…" aria-label="Hledat v odkazech" value={query}
            onChange={event => change({ query: event.target.value })} /></label>
        <Segmented label="Rozsah" value={scope} options={{ content: 'Obsah stránky', all: 'Celá stránka' }} onChange={value => change({ scope: value })} />
        <select className="ui-field ui-select" aria-label="Umístění" value={place} onChange={event => change({ place: event.target.value })}>
          <option value="all">Umístění</option>
          {Object.entries(places).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        <select className="ui-field ui-select" aria-label="Vlastnosti" title={issue === 'any' ? 'S některým nálezem' : Object.entries({ ...properties, ...localFindings }).find(([key]) => key === issue)?.[1]} value={issue} onChange={event => change({ issue: event.target.value })}>
          <option value="all">Vlastnosti</option><option value="any">S některým nálezem</option>
          {Object.entries({ ...properties, ...localFindings }).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        <span className="ms-auto flex gap-2">
          <button type="button" data-tip="Seskupit shodné cíle" aria-label="Seskupit shodné" className={'ui-button ui-button-sm pi-group-targets' + (grouped ? ' ui-button-primary' : '')} aria-pressed={grouped}
            onClick={() => { setGrouped(!grouped); setOpened(new Set()); change({ unique: false }) }}><Layers className="size-4" aria-hidden /><span>Seskupit shodné</span></button>
          <button type="button" className="icon-button" disabled={!filtered && !grouped && !unnamed} data-tip="Zrušit filtry" aria-label="Zrušit filtry"
            onClick={() => { change(reset); setGrouped(false); setUnnamed(false) }}><FilterX className="size-4" aria-hidden /></button>
        </span>
      </div>
      <div className="pi-rel-caption">
        <p role="status" {...(linked && issue === requested ? { 'data-item': 'issue:' + requested } : {})}>
          {grouped && `${matches.length} z ${scoped.length} výskytů · `}
          {`Zobrazeno ${Math.min(limit, groups.length)} z ${filters.unique ? unique : grouped ? groups.length : scoped.length} ${filters.unique ? 'URL · první odpovídající výskyt' : grouped ? 'skupin' : 'výskytů'}`}
          {filtered && !grouped && groups.length > limit && ` · filtru odpovídá ${groups.length}`}
          {unknown > 0 && <span title="Maskované adresy nelze bezpečně sloučit"> · Bez rozlišitelné URL · {unknown}</span>}
        </p>
        {!!flagged && <button className="pi-link-finding" aria-pressed={issue === 'any'} type="button"
          data-tip="Odkazy s alespoň jedním nálezem v aktuálním rozsahu" onClick={() => change({issue: issue === 'any' ? 'all' : 'any'})}>
          <CircleAlert size={14} aria-hidden />S nálezem · {flagged}</button>}
        {controls && !items.length && <span>Tlačítka bez cíle · 0</span>}
        {!!items.length && <button type="button" onClick={() => {
          buttonList.current?.focus({ preventScroll: true })
          buttonList.current?.scrollIntoView({ block: 'start' })
        }}>Tlačítka bez cíle · {buttons.length}<ArrowDown size={14} aria-hidden /></button>}
      </div>
    </div>
    {!data.otherLinks && !!empty && <p className="text-xs text-muted-foreground">Prázdné href mimo tabulku · {empty}</p>}
    {!data.linkDetails && <p>Text a atributy odkazů nejsou v této evidenci dostupné.</p>}
    {!visible.length ? <div className="pi-rel-empty"><Link2 size={22} aria-hidden />
      {filtered ? 'Filtrům neodpovídá žádný odkaz.' : rows.length ? 'V obsahu nejsou odkazy. Zkuste rozsah Celá stránka.' : 'V evidenci nejsou odkazy.'}</div> :
      <div>
        <table className="link-table" aria-label="Odkazy">
          <thead><tr><th>Text odkazu a cílová URL</th><th className="w-28">Typ</th><th className="w-36">Umístění</th><th className="w-40 text-right">Akce</th></tr></thead>
          <tbody>{groups.slice(0, limit).map(group => {
            const [row] = group
            if (group.length === 1) return <Fragment key={row.index}>
              <tr className={open === row.index ? "link-group-open" : ""} data-link-index={row.index} data-item={'link:' + row.index}>{cells(row)}<td className="py-2">{actions(row, true)}</td></tr>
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
                    {occurrence.issues.length > 0 && <span className="block text-xs">{occurrence.issues.map(id => findings[id]).join(' · ')}</span>}{feedback(occurrence)}</td>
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
    {(!controls || !!items.length) && <section aria-label="Ostatní tlačítka" className="pi-other-controls space-y-2" ref={buttonList} tabIndex={-1}>
      <h3 className="flex flex-wrap items-center gap-3 font-semibold">Tlačítka bez cílové URL · {controls ? items.length : '—'}
        {controls && <label className="text-xs font-normal"><input type="checkbox" checked={unnamed} onChange={e => setUnnamed(e.target.checked)} /> Jen bez doloženého názvu</label>}</h3>
      {!controls ? <p>Tlačítka nejsou v této evidenci dostupná. Spusťte analýzu otevřené stránky.</p> : <>
        <p role="status" className="text-xs text-muted-foreground" {...(unnamedRequested && unnamed ? { 'data-item': 'control:unnamed', tabIndex: -1 } : {})}>
          Zobrazeno {buttons.length} z {items.length} · {scope === 'all' ? 'celá stránka' : 'obsah stránky, viditelné'}{unnamed ? ' · jen bez doloženého názvu' : ''}{needle ? ' · podle hledání' : ''}</p>
        {buttons.length > 0 && <table className="link-table" aria-label="Tlačítka">
          <tbody>{buttons.map((item, i) => <tr key={i} data-control="" data-item={'control:' + item.index}>
            <td className="py-2 pe-3"><span className="block truncate font-medium" title={item.name}>{item.name}</span>
              <span className="block font-mono text-xs text-muted-foreground">Bez cílové URL ({item.target})</span>
              {(item.hidden || item.issues.length > 0) && <span className="block text-xs">{[item.hidden && 'Skryté', ...item.issues].filter(Boolean).join(' · ')}</span>}</td>
            <td className="w-28 py-2"><span className="type-badge">Tlačítko</span></td>
            <td className="w-36 py-2 text-muted-foreground">{item.place}</td>
            <td className="w-40 py-2 text-right text-xs text-muted-foreground">{item.type.replace('Tlačítko · ', '')}</td>
          </tr>)}</tbody>
        </table>}
      </>}
    </section>}
    {controls && <p className="text-xs text-muted-foreground">AXO neotevírá odkazy, nemačká tlačítka ani neodesílá formuláře. CTA vychází z označení na stránce. Citlivé části adres jsou skryté.</p>}
  </section>
}

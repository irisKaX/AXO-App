import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, Code2, Crosshair, EyeOff, Layers, Search } from 'lucide-react'
import type { PageMetadata } from '../../core/bridge/bridge'
import { headingTarget, locateHeading, locateMessages } from '../xray/locate'
import { characters } from './metadataRules'
import { EvidencePanel } from './HtmlEvidence'
import { CopyIcon } from './InspectorMetadata'
import { useSectionSummary } from './summary'

type Heading = PageMetadata['headings'][number]
type Props = {
  /** The complete collected list in DOM order, including headings outside the page content (#32). */
  headings: Heading[]
  complete: boolean
  /** Live tab, evidence URL and the read's locator; only for the current analysis of an open tab. */
  locate?: { tabId: number; url: string; locator: string }
  /** #94 P3: `level:N`, `visibility:hidden` or `heading:<index>` from a Preflight finding. */
  item?: string
}

const visibilities = { all: 'Všechny', visible: 'Viditelné', hidden: 'Skryté' } as const
const concealed = (h: Heading) => !!(h.hidden || h.srOnly)
const label = (h: Heading) => h.text || (h.textUnavailable ? 'Text nedostupný (formulář nebo editovatelná oblast)' : 'Prázdný nadpis')
const length = (h: Heading) => h.textUnavailable ? '? zn.' : characters(h.text) + ' zn.'

/** A pair of segmented choices; the pressed one is filled. */
export function Segmented<T extends string>({ value, options, onChange, label: name }: { value: T; options: Record<T, string>; onChange: (value: T) => void; label: string }) {
  return <div role="group" aria-label={name} className="segmented">
    {(Object.keys(options) as T[]).map(key => <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>{options[key]}</button>)}
  </div>
}

/**
 * #94 I5 (Stitch 01/02, Iris 17. 12. 2026): the real H1–H6 structure in DOM order with repetitions and skipped levels.
 * Counts filter by level; the tree collapses by branch; each row offers show on page, copy text and its HTML evidence.
 * "Seskupit shodné" groups equal texts without changing the counts, which stay occurrences. Results belong to Preflight.
 */
export function InspectorHeadings({ headings, complete, locate, item }: Props) {
  const linked = item?.startsWith('heading:') ? headings[Number(item.slice(8))] : undefined
  const [level, setLevel] = useState<number | undefined>(item?.startsWith('level:') ? Number(item.slice(6)) : undefined)
  const [scope, setScope] = useState<'content' | 'all'>(linked?.global ? 'all' : 'content')
  const [visibility, setVisibility] = useState<keyof typeof visibilities>(item === 'visibility:hidden' ? 'hidden' : 'all')
  const [query, setQuery] = useState('')
  const [grouped, setGrouped] = useState(false)
  const [collapsed, setCollapsed] = useState(new Set<number>())
  const [opened, setOpened] = useState(new Set<number>())
  const [evidence, setEvidence] = useState<number>()
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const sourceIndex = useMemo(() => new Map(headings.map((h, i) => [h, i])), [headings])
  const placed = useMemo(() => headings.filter(h => scope === 'all' || !h.global), [headings, scope])
  const positions = useMemo(() => new Map(placed.map((h, i) => [h, i])), [placed])
  const counts = useMemo(() => {
    const totals = Array<number>(6).fill(0)
    for (const h of placed) totals[h.level - 1]++
    return totals
  }, [placed])
  const needle = query.trim().toLocaleLowerCase('cs')
  const filtered = !!level || visibility !== 'all' || !!needle
  const shown = useMemo(() => placed.filter(h => (!level || h.level === level) && (visibility === 'all' || (visibility === 'hidden') === concealed(h))
    && (!needle || h.text.toLocaleLowerCase('cs').includes(needle))), [placed, level, visibility, needle])
  // A heading's branch: the following headings of a deeper level, up to the next one of its own level or higher.
  const children = useMemo(() => placed.map((h, i) => {
    let end = i + 1
    while (end < placed.length && placed[end].level > h.level) end++
    return end - i - 1
  }), [placed])
  const groups = useMemo(() => {
    const map = new Map<string, Heading[]>()
    for (const h of shown) {
      const key = h.text || '\u0000' + sourceIndex.get(h)
      const group = map.get(key)
      if (group) group.push(h)
      else map.set(key, [h])
    }
    return [...map.values()]
  }, [shown, sourceIndex])
  const hidden = headings.filter(concealed).length
  useSectionSummary(`${headings.length} celkem · ` + (grouped ? `seskupeno do ${groups.length} ${groups.length === 1 ? 'textu' : 'různých textů'}`
    : `${hidden} ${hidden === 1 ? 'skrytý' : hidden > 1 && hidden < 5 ? 'skryté' : 'skrytých'}`) + (complete ? '' : ' · částečná data'))
  async function show(heading: Heading) {
    const target = locate && headingTarget(headings, heading, locate.locator)
    if (!locate || !target) return setStatus(locateMessages.changed)
    setBusy(true)
    setStatus('Hledání nadpisu na stránce…')
    setStatus(locateMessages[await locateHeading(locate.tabId, locate.url, target)])
    setBusy(false)
  }
  const toggle = (set: Set<number>, update: (s: Set<number>) => void, key: number) => {
    const next = new Set(set); if (next.has(key)) next.delete(key); else next.add(key); update(next)
  }
  // Jump whole collapsed branches. Keep both DOM and scope indices stable while filtering.
  const visibleRows = useMemo(() => {
    if (filtered || !collapsed.size) return shown
    const rows: Heading[] = []
    for (let i = 0; i < placed.length; i++) {
      rows.push(placed[i])
      if (collapsed.has(i)) i += children[i]
    }
    return rows
  }, [filtered, shown, placed, collapsed, children])
  const parents = useMemo(() => {
    const stack: Heading[] = []
    return headings.map(h => {
      while (stack.length && stack[stack.length - 1].level >= h.level) stack.pop()
      const parent = stack.at(-1)
      stack.push(h)
      return parent
    })
  }, [headings])
  const expanded = grouped ? groups.some(g => g.length > 1 && opened.has(sourceIndex.get(g[0])!)) : !collapsed.size
  const canFold = grouped ? groups.some(g => g.length > 1) : children.some(n => n > 0)
  const actions = (heading: Heading, index: number) => <span className="row-actions">
    <button type="button" className="icon-button" disabled={!locate || busy} data-tip={locate ? 'Ukázat na stránce' : 'Ukázat na stránce · jen pro aktuální analýzu otevřené karty'}
      aria-label={`Ukázat na stránce H${heading.level} ${heading.text}`} onClick={() => void show(heading)}><Crosshair className="size-4" aria-hidden /></button>
    <CopyIcon label={`text H${heading.level}`} value={heading.text} />
    <button type="button" className="icon-button" aria-pressed={evidence === index} data-tip="HTML důkaz" aria-label={`HTML důkaz H${heading.level} ${heading.text}`}
      onClick={() => setEvidence(evidence === index ? undefined : index)}><Code2 className="size-4" aria-hidden /></button>
  </span>
  const evidenceRow = (heading: Heading, index: number) => evidence === index && locate !== undefined
    ? <EvidencePanel live={locate} target={headingTarget(headings, heading, locate.locator)} />
    : evidence === index ? <EvidencePanel /> : null
  const badge = (heading: Heading) => <span className={'level-badge' + (heading.level === 1 ? ' level-badge-strong' : '')}>H{heading.level}</span>
  const hiddenMark = (heading: Heading) => concealed(heading) && <span title={heading.srOnly ? 'Jen pro čtečky' : 'Skrytý'} className="text-muted-foreground">
    <EyeOff className="size-3.5" aria-hidden /><span className="sr-only">{heading.srOnly ? 'jen pro čtečky' : 'skrytý'}</span></span>
  const indent = (heading: Heading) => ({ paddingInlineStart: `calc(${heading.level - 1} * var(--outline-step, 20px))` })
  return <div className="pi-outline" data-headings="">
    <div className="inspector-filters">
      <div role="group" aria-label="Počty nadpisů podle úrovně · filtr" className="pi-levels">
        {counts.map((count, i) => { const n = i + 1
          return <button key={n} type="button" aria-pressed={level === n} onClick={() => setLevel(level === n ? undefined : n)}
            className="stat-filter" disabled={!count && level !== n} title={`Filtrovat nadpisy H${n}`}>
            <span className="font-mono text-xs">H{n}</span><b>{count}</b>
            <span className="pi-ruler" aria-hidden><span style={{ width: count / Math.max(...counts, 1) * 100 + '%' }} /></span>
          </button> })}
      </div>
      <div className="pi-outline-actions">
        <label className="search-field"><Search className="size-4" aria-hidden />
          <input type="search" className="ui-field" placeholder="Hledat nadpis…" aria-label="Hledat nadpis" value={query} onChange={e => setQuery(e.target.value)} /></label>
        <Segmented label="Viditelnost" value={visibility} options={visibilities} onChange={setVisibility} />
        <Segmented label="Rozsah" value={scope} options={{ content: 'Obsah stránky', all: 'Celá stránka' }} onChange={value => {
          setScope(value)
          setCollapsed(new Set())
          setOpened(new Set())
          setEvidence(undefined)
        }} />
        <span className="ms-auto flex gap-2">
          <button type="button" className={'ui-button ui-button-sm' + (grouped ? ' ui-button-primary' : '')} aria-pressed={grouped}
            onClick={() => { setGrouped(!grouped); setOpened(new Set()); setEvidence(undefined) }}><Layers className="size-4" aria-hidden />Seskupit shodné</button>
          {!filtered && canFold && <button type="button" className="ui-button ui-button-sm" onClick={() => {
            if (grouped) setOpened(expanded ? new Set() : new Set(groups.filter(g => g.length > 1).map(g => sourceIndex.get(g[0])!)))
            else setCollapsed(collapsed.size ? new Set() : new Set(placed.map((_, i) => i).filter(i => children[i] > 0)))
          }}>{expanded ? <><ChevronsDownUp size={16} aria-hidden />Sbalit vše</> : <><ChevronsUpDown size={16} aria-hidden />Rozbalit vše</>}</button>}
        </span>
      </div>
    </div>
    {status && <p role="status" className="text-sm">{status}</p>}
    {filtered && <p role="status" className="pi-outline-results">Zobrazeno {shown.length} z {placed.length}
      {' '}<button type="button" className="underline" onClick={() => { setLevel(undefined); setVisibility('all'); setQuery('') }}>Zrušit filtry</button></p>}
    {!shown.length ? <p className="pi-outline-empty">{headings.length ? 'Filtrům neodpovídá žádný nadpis.' : complete ? 'Stránka nemá žádné nadpisy.' : 'Nadpisy nejsou v této evidenci úplné.'}</p>
      : grouped ? <ol aria-label="Seskupené nadpisy" className="heading-tree">
        {groups.map((group, g) => {
          const [first] = group
          const groupKey = sourceIndex.get(first)!
          const open = opened.has(groupKey)
          if (group.length === 1) {
            const index = sourceIndex.get(first)!
            return <li key={g} data-heading={first.level} data-heading-index={index}>
              <div className="tree-row" style={indent(first)}><span className="tree-toggle" />{badge(first)}
                <span className="tree-text">{label(first)}</span><span className="tree-meta">{length(first)}</span>{hiddenMark(first)}{actions(first, index)}</div>
              {evidenceRow(first, index)}
            </li>
          }
          return <li key={g} data-heading={first.level} data-heading-group={group.length}>
            <div className={'tree-row' + (open ? ' tree-row-open' : '')} style={indent(first)}>
              <button type="button" className="tree-toggle" aria-expanded={open} aria-label={(open ? 'Sbalit ' : 'Rozbalit ') + first.text}
                onClick={() => toggle(opened, setOpened, groupKey)}>{open ? <ChevronDown className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}</button>
              {badge(first)}<span className="tree-text">{label(first)}</span><span className="count-badge">× {group.length}</span>
              <span className="tree-meta">{length(first)}</span>
              <span className="row-actions"><CopyIcon label={`text H${first.level}`} value={first.text} /></span>
            </div>
            {open && <ol className="tree-occurrences" style={indent(first)}>
              {group.map((heading, n) => { const index = sourceIndex.get(heading)!; const parent = parents[index]
                return <li key={index} data-heading-index={index}>
                  <div className="tree-row tree-row-sub"><span className="font-mono text-xs text-muted-foreground">#{n + 1}</span>{badge(heading)}
                    <span className="tree-text">{label(heading)}</span><span className="tree-meta">{length(heading)}{parent ? ` · pod H${parent.level} „${parent.text}“` : ''}</span>
                    {hiddenMark(heading)}{actions(heading, index)}</div>
                  {evidenceRow(heading, index)}
                </li> })}
            </ol>}
          </li>
        })}
      </ol>
      : <ol aria-label="Hierarchie nadpisů" className="heading-tree">
        {visibleRows.map(heading => {
          const index = sourceIndex.get(heading)!, position = positions.get(heading)!
          const branch = !filtered && children[position] > 0
          return <li key={index} className="pi-tree-spot" data-heading={heading.level} data-heading-index={index}>
            <span className="pi-order" title="Pořadí nadpisu na stránce" aria-hidden>{String(index + 1).padStart(2, '0')}</span>
            <div className="tree-row" style={indent(heading)}>
              {branch ? <button type="button" className="tree-toggle" aria-expanded={!collapsed.has(position)}
                aria-label={(collapsed.has(position) ? 'Rozbalit ' : 'Sbalit ') + heading.text} onClick={() => toggle(collapsed, setCollapsed, position)}>
                {collapsed.has(position) ? <ChevronRight className="size-4" aria-hidden /> : <ChevronDown className="size-4" aria-hidden />}</button>
                : <span className="tree-toggle" />}
              {badge(heading)}<span className={'tree-text' + (heading.level <= 2 ? ' font-medium' : '') + (concealed(heading) ? ' text-muted-foreground' : '')}>{label(heading)}</span>
              {branch && collapsed.has(position) && <span className="count-badge">+ {children[position]}</span>}
              <span className="tree-meta">{length(heading)}</span>{hiddenMark(heading)}{actions(heading, index)}
            </div>
            {evidenceRow(heading, index)}
          </li>
        })}
      </ol>}
  </div>
}

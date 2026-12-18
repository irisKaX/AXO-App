import { Fragment, useState, type ReactNode } from 'react'
import { filterRows, findings, localFindings, initial, places, type LinkData, type LinkRow } from './linkAnalysis'

export function LinkTable({ rows, data, actions, linked, issue: requested }: {
  rows: LinkRow[]
  data: LinkData
  actions: (row: LinkRow) => ReactNode
  /** #94 P3: the property filter a Preflight finding opens. */
  linked?: number
  issue?: string
}) {
  const [limit, setLimit] = useState(() => Math.max(100, 1 + rows.findIndex(row => row.index === linked)))
  const [filters, set] = useState(() => requested && requested in localFindings ? { ...initial, issue: requested } : initial)
  const [open, expand] = useState<number | undefined>(linked)
  function change(patch: Partial<typeof initial>) {
    set({ ...filters, ...patch })
    setLimit(100)
    expand(undefined)
  }
  const visible = filterRows(rows, filters)
  const internal = rows.filter(row => row.kind === 'internal').length
  const external = rows.filter(row => row.kind === 'external').length
  const cta = rows.filter(row => row.detail?.cta).length
  const unique = new Set(rows.filter(row => row.url).map(row => row.display)).size
  function stat(title: string, number: number, active: boolean, patch: Partial<typeof initial>) {
    return <button type="button" className="ui-button justify-start py-2 text-left"
      aria-pressed={active} onClick={() => change(patch)}>
      <span className="block text-xl font-semibold tabular-nums">{number}</span>{title}
    </button>
  }
  const { kind, place, issue, query } = filters
  const empty = data.diagnostics?.emptyLinks
  return <section aria-label="Analýza odkazů" className="min-w-0 space-y-3 text-sm">
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
      {stat('Odkazy na stránce', rows.length, !query && kind === 'all' && place === 'all' && issue === 'all' && !filters.unique, initial)}
      {stat('Interní', internal, kind === 'internal', { kind: kind === 'internal' ? 'all' : 'internal' })}
      {stat('Externí', external, kind === 'external', { kind: kind === 'external' ? 'all' : 'external' })}
      {stat('CTA odkazy', cta, kind === 'cta', { kind: kind === 'cta' ? 'all' : 'cta' })}
      {stat('Unikátní URL', unique, filters.unique, { unique: !filters.unique })}
    </div>
    <p className="text-muted-foreground">Počty celé stránky včetně hlavičky, menu a patičky; obsah stránky vyberte filtrem Umístění.
      Unikátní URL a počty výskytů vycházejí ze zobrazených HTTP(S) adres. Maskované varianty mohou splývat.
      Maskování se týká adresy, text odkazu může obsahovat kontaktní údaje. CTA označuje odkaz s rolí nebo třídou tlačítka podle značek stránky, ne obchodní význam.</p>
    {!data.otherLinks && !!empty && <p className="border-l-2 pl-2">Prázdné href mimo tabulku · {empty}</p>}
    {!data.linkDetails && <p>Text a atributy odkazů nejsou v této evidenci dostupné.</p>}
    <div className="inspector-filters flex flex-wrap items-end gap-2">
      <label className="grid grow gap-1">Hledat v odkazech
        <input type="search" className="min-w-0 rounded border p-2" placeholder="Text, URL, CMS ID, rel, target" value={query}
          onChange={event => change({ query: event.target.value })} />
      </label>
      <label className="grid gap-1">Typ odkazu
        <select className="rounded border p-2" value={kind} onChange={event => change({ kind: event.target.value })}>
          <option value="all">Všechny typy</option><option value="internal">Interní</option><option value="external">Externí</option><option value="cta">CTA odkazy</option><option value="other">Ostatní a prázdné</option>
        </select>
      </label>
      <label className="grid gap-1">Umístění
        <select className="rounded border p-2" value={place} onChange={event => change({ place: event.target.value })}>
          <option value="all">Všechna umístění</option><option value="content">Obsah stránky</option>
          {Object.entries(places).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <label className="grid gap-1">Vlastnost
        <select className="rounded border p-2" value={issue} onChange={event => change({ issue: event.target.value })}>
          <option value="all">Všechny odkazy</option><option value="any">S některou vlastností</option>
          {Object.entries(localFindings).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <button className="nav-item underline" onClick={() => change(initial)}>Zrušit filtry</button>
    </div>
    <p role="status" {...(requested && filters.issue === requested ? { "data-item": "issue:" + requested } : {})}>Zobrazeno {Math.min(limit, visible.length)} z {filters.unique ? unique : rows.length} {filters.unique ? 'URL · první odpovídající výskyt' : 'výskytů'}</p>
    {!visible.length ? <p>{rows.length ? 'Filtrům neodpovídá žádný odkaz.' : 'V evidenci nejsou odkazy.'}</p> :
      <div className="overflow-x-auto">
        <table className="w-full min-w-[30rem] table-fixed text-left [overflow-wrap:anywhere]" aria-label="Odkazy">
          <thead className="bg-muted"><tr>
            <th className="w-[42%] p-2">Text a cílová URL</th><th className="w-[19%] p-2">Umístění</th>
            <th className="p-2">Vlastnosti</th><th className="w-20 p-2 text-right">Výskyty</th>
          </tr></thead>
          <tbody>{visible.slice(0, limit).map(row => {
            const { index, detail, display, issues } = row
            const expanded = open === index
            return <Fragment key={index}>
              <tr data-item={'link:' + index} className="border-b border-border align-top hover:bg-muted">
                <td className="p-2"><button className="block w-full text-left" aria-expanded={expanded}
                  onClick={() => expand(expanded ? undefined : index)}>
                  <span className="font-semibold underline underline-offset-2">{detail?.anchor || (detail ? 'Bez textu' : 'Text nedostupný')}</span>
                  <span className="block text-muted-foreground">{display}</span>
                  <span className="text-xs">{expanded ? '− Skrýt detail' : '+ Detail'}</span>
                </button></td>
                <td className="p-2">{places[row.location]}<br/><span className="text-muted-foreground">{row.detail?.cta ? 'CTA · ' : ''}{row.kind === 'internal' ? 'Interní' : row.kind === 'external' ? 'Externí' : 'Ostatní'}</span></td>
                <td className="p-2">{issues.length
                  ? issues.map(id => <p key={id}>{findings[id]}</p>)
                  : '—'}</td>
                <td className="p-2 text-right tabular-nums">{row.count ?? '—'}</td>
              </tr>
              {expanded && <tr><td colSpan={4} className="space-y-2 border-b bg-muted p-3">
                <p className="font-semibold">Výskyt č. {row.position + 1} · {display}</p>
                <p>target · {detail ? detail.target || 'neuveden' : 'nezjištěn'}　 rel · {detail ? detail.rel || 'neuveden' : 'nezjištěn'}
                  {detail?.cmsId && ' · CMS ID ' + detail.cmsId}{detail?.action && ' · akce · ' + (detail.action === 'popup' ? 'dialog / nabídka (skript)' : 'přepnutí obsahu (skript)')}
                  {detail && ' · ' + (detail.global ? 'globální prvek' : 'obsah stránky')}</p>
                {issues.length > 0 && <p>{issues.map(id => findings[id]).join(' · ')}</p>}
                {actions(row)}
              </td></tr>}
            </Fragment>
          })}</tbody>
        </table>
        {limit < visible.length && <button className="ui-button my-2" onClick={() => setLimit(limit + 100)}>
          Zobrazit další odkazy · zbývá {visible.length - limit}
        </button>}
      </div>}
  </section>
}

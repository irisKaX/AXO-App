import { Fragment, useState, type ReactNode } from 'react'
import { filterRows, findings, initial, places, type LinkData, type LinkRow } from './linkAnalysis'

export function LinkTable({ rows, data, actions, batch }: {
  rows: LinkRow[]
  data: LinkData
  actions: (row: LinkRow) => ReactNode
  batch?: (rows: LinkRow[]) => ReactNode
}) {
  const [filters, set] = useState(initial)
  const [open, expand] = useState<number>()
  function change(patch: Partial<typeof initial>) {
    set({ ...filters, ...patch })
    expand(undefined)
  }
  const visible = filterRows(rows, filters)
  const internal = rows.filter(row => row.kind === 'internal').length
  const unique = new Set(rows.map(row => row.display)).size
  const targets = (issue: 'broken' | 'redirect') => new Set(rows.filter(row => row.issues.includes(issue)).map(row => row.url)).size
  function stat(title: string, number: number, active: boolean, patch: Partial<typeof initial>) {
    return <button type="button" className="rounded border px-3 py-2 text-left hover:border-black aria-pressed:bg-black aria-pressed:text-white"
      aria-pressed={active} onClick={() => change(patch)}>
      <span className="block text-xl font-semibold tabular-nums">{number}</span>{title}
    </button>
  }
  const { kind, place, issue, query } = filters
  const empty = data.diagnostics?.emptyLinks
  return <section aria-label="Analýza odkazů" className="min-w-0 space-y-3 text-sm">
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
      {stat('Celkem', rows.length, !query && kind === 'all' && place === 'all' && issue === 'all' && !filters.unique, initial)}
      {stat('Interní', internal, kind === 'internal', { kind: kind === 'internal' ? 'all' : 'internal' })}
      {stat('Externí', rows.length - internal, kind === 'external', { kind: kind === 'external' ? 'all' : 'external' })}
      {stat('Unikátní URL', unique, filters.unique, { unique: !filters.unique })}
      {stat('Přesměrování', targets('redirect'), issue === 'redirect', { issue: issue === 'redirect' ? 'all' : 'redirect' })}
      {stat('Nefunkční cíle', targets('broken'), issue === 'broken', { issue: issue === 'broken' ? 'all' : 'broken' })}
    </div>
    <p className="text-neutral-600">Souhrn celé evidence HTTP(S). Unikátní URL a počty výskytů vycházejí ze zobrazených adres.
      Maskované varianty mohou splývat. Přesměrování a chyby počítají jen ověřené cíle.</p>
    {!!empty && <p className="border-l-2 pl-2">Prázdné href mimo tabulku · {empty}</p>}
    {!data.linkDetails && <p>Text a atributy odkazů nejsou v této evidenci dostupné.</p>}
    <div className="flex flex-wrap items-end gap-2">
      <label className="grid grow gap-1">Hledat v odkazech
        <input type="search" className="min-w-0 rounded border p-2" placeholder="Text, URL, CMS ID, rel, target" value={query}
          onChange={event => change({ query: event.target.value })} />
      </label>
      <label className="grid gap-1">Typ odkazu
        <select className="rounded border p-2" value={kind} onChange={event => change({ kind: event.target.value })}>
          <option value="all">Všechny typy</option><option value="internal">Interní</option><option value="external">Externí</option>
        </select>
      </label>
      <label className="grid gap-1">Umístění
        <select className="rounded border p-2" value={place} onChange={event => change({ place: event.target.value })}>
          <option value="all">Všechna umístění</option><option value="content">Obsah dle Overview</option>
          {Object.entries(places).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <label className="grid gap-1">Nález
        <select className="rounded border p-2" value={issue} onChange={event => change({ issue: event.target.value })}>
          <option value="all">Všechny odkazy</option><option value="any">S nálezem</option>
          {Object.entries(findings).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <button className="nav-item underline" onClick={() => change(initial)}>Zrušit filtry</button>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p role="status">Zobrazeno {visible.length} z {filters.unique ? unique : rows.length} {filters.unique ? 'URL · první odpovídající výskyt' : 'výskytů'}</p>
      {batch?.(visible)}
    </div>
    {!visible.length ? <p>{rows.length ? 'Filtrům neodpovídá žádný odkaz.' : 'V evidenci nejsou HTTP(S) odkazy.'}</p> :
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] table-fixed text-left [overflow-wrap:anywhere]" aria-label="Odkazy">
          <thead className="bg-neutral-100"><tr>
            <th className="w-[42%] p-2">Text a cílová URL</th><th className="w-[19%] p-2">Umístění</th>
            <th className="p-2">Stav a nálezy</th><th className="w-20 p-2 text-right">Výskyty</th>
          </tr></thead>
          <tbody>{visible.map(row => {
            const { index, detail, display, issues, check } = row
            const expanded = open === index
            return <Fragment key={index}>
              <tr className="border-b border-neutral-200 align-top hover:bg-neutral-50">
                <td className="p-2"><button className="block w-full text-left" aria-expanded={expanded}
                  onClick={() => expand(expanded ? undefined : index)}>
                  <span className="font-semibold underline underline-offset-2">{detail?.anchor || (detail ? 'Bez textu' : 'Text nedostupný')}</span>
                  <span className="block text-neutral-600">{display}</span>
                  <span className="text-xs">{expanded ? '− Skrýt detail' : '+ Detail'}</span>
                </button></td>
                <td className="p-2">{places[row.location]}<br/><span className="text-neutral-600">{row.kind === 'internal' ? 'Interní' : 'Externí'}</span></td>
                <td className="p-2">{check?.label ?? 'Neověřeno'}
                  {issues.filter(id => id !== 'redirect' && id !== 'broken').map(id => <p key={id} className="font-medium">{findings[id]}</p>)}</td>
                <td className="p-2 text-right tabular-nums">{row.count}</td>
              </tr>
              {expanded && <tr><td colSpan={4} className="space-y-2 border-b bg-neutral-50 p-3">
                <p className="font-semibold">Výskyt č. {index + 1} · {display}</p>
                <p>target · {detail ? detail.target || 'neuveden' : 'nezjištěn'}　 rel · {detail ? detail.rel || 'neuveden' : 'nezjištěn'}
                  {detail?.cmsId && ' · CMS ID ' + detail.cmsId}</p>
                {issues.length > 0 && <p>{issues.map(id => findings[id]).join(' · ')}</p>}
                {actions(row)}
              </td></tr>}
            </Fragment>
          })}</tbody>
        </table>
      </div>}
  </section>
}

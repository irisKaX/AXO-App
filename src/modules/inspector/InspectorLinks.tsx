import { useState } from 'react'
import { type PageMetadata } from '../../core/bridge/bridge'
import { type SiteAccess } from '../../core/bridge/siteAccess'
import { isPageContent } from '../../core/collector/relevance'
import { linkTarget, type LiveSource } from '../xray/locate'
import { HtmlEvidence, ShowOnPage } from './HtmlEvidence'
import { batchLimit, useLinkChecks } from './linkCheck'

const places = { main: 'Tělo stránky', mega: 'Mega menu', header: 'Hlavička', footer: 'Patička', unknown: 'Nezařazeno' }
type Data = Pick<PageMetadata, 'url' | 'links' | 'linkDetails'>

/** `live`: the tab and `linkLocator` of the current analysis, for localization and HTML evidence (#53, #63). */
export function InspectorLinks({ data, access, live }: { data: Data; access: SiteAccess; live?: LiveSource }) {
  const [filter, setFilter] = useState('')
  const [kind, setKind] = useState('all')
  const [place, setPlace] = useState('all')
  const checks = useLinkChecks(access)
  const origin = new URL(data.url).origin
  const rows = data.links.map((url, i) => {
    const details = data.linkDetails?.[i]
    const location = details?.location ?? 'unknown'
    const type = new URL(url).origin === origin ? 'internal' : 'external'
    return { url, i, details, location, type }
  }).filter(({ url, details, location, type }) =>
    (kind === 'all' || kind === type) &&
    (place === 'all' || (place === 'content' ? isPageContent(details) : place === location)) &&
    (url + ' ' + (details?.anchor ?? '')).toLowerCase().includes(filter.trim().toLowerCase()))

  return <>
    <div className="flex flex-wrap gap-3 text-sm">
      <label className="grid gap-1">Filtrovat odkazy
        <input className="border px-2" value={filter} onChange={event => setFilter(event.target.value)} />
      </label>
      <label className="grid gap-1">Typ odkazu
        <select className="border" value={kind} onChange={event => setKind(event.target.value)}>
          <option value="all">Všechny typy</option><option value="internal">Interní</option><option value="external">Externí</option>
        </select>
      </label>
      <label className="grid gap-1">Umístění
        <select className="border" value={place} onChange={event => setPlace(event.target.value)}>
          <option value="all">Všechna umístění</option>
          <option value="content">Obsah dle Overview</option>
          {Object.entries(places).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
    </div>
    <p role="status">Zobrazeno {rows.length} z {data.links.length} výskytů včetně navigace.</p>
    {!data.linkDetails && <p>Text a atributy odkazů nejsou v této evidenci dostupné.</p>}
    <p className="text-sm">Hodnoty parametrů a složité fragmenty adres jsou skryty. V rozšíření lze ručně ověřit veřejné stránky O2 (sekce Osobní) s již povoleným přístupem,
      jiné weby AXO neověřuje. Kontrola HEAD nepoužívá přihlášení ani nenásleduje přesměrování. Neověřený odkaz může fungovat.</p>
    {rows.some(row => checks.eligible(row.url, row.details)) && <div className="flex flex-wrap items-center gap-2 text-sm">
      <button type="button" className="nav-item border disabled:opacity-50" disabled={!!checks.pending}
        onClick={() => void checks.verifyAll(rows)}>Ověřit zobrazené (nejvýše {batchLimit})</button>
      {checks.pending && <button type="button" className="underline" onClick={checks.cancel}>Zastavit</button>}
    </div>}
    {['internal','external'].filter(type => kind === 'all' || kind === type).map(type => {
      const group = rows.filter(row => row.type === type)
      return <div key={type}>
        <h3 className="font-semibold">{type === 'internal' ? 'Interní' : 'Externí'} odkazy ({group.length})</h3>
        <ul className="divide-y">{group.map(({ url, i, details, location }) => {
          const eligible = checks.eligible(url, details)
          const target = live && linkTarget(data.linkDetails, i, live.locator)
          return <li key={i} className="space-y-1 py-2">
            <p className="[overflow-wrap:anywhere]">{details?.display || url}</p>
            <p className="text-sm">{places[location]} · {details?.anchor || 'Bez textu'} {details?.rel && 'rel=' + details.rel} {details?.target && 'target=' + details.target}</p>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {eligible && <button type="button" className="nav-item border disabled:opacity-50" disabled={!!checks.pending}
                aria-label={'Ověřit dostupnost ' + url} onClick={() => void checks.verify(url, details)}>Ověřit dostupnost</button>}
              <span role="status">{eligible && checks.pending === url ? 'Ověřuji…' : (eligible && checks.results.get(url)?.label) || 'Neověřeno'}</span>
              <ShowOnPage live={live} target={target} label={details?.anchor || url} />
            </div>
            <HtmlEvidence key={live?.locator} live={live} target={target} />
          </li>
        })}</ul>
      </div>
    })}
  </>
}

import { useEffect, useRef, useState } from 'react'
import { nativeApp, type PageMetadata } from '../../core/bridge/bridge'
import { covers, type SiteAccess } from '../../core/bridge/siteAccess'
import { isPageContent } from '../../core/collector/relevance'
import { checkLink, publicPage } from './linkCheck'

const places = { main: 'Tělo stránky', mega: 'Mega menu', header: 'Hlavička', footer: 'Patička', unknown: 'Nezařazeno' }
type Data = Pick<PageMetadata, 'url' | 'links' | 'linkDetails'>

export function InspectorLinks({ data, access }: { data: Data; access: SiteAccess }) {
  const [filter, setFilter] = useState('')
  const [kind, setKind] = useState('all')
  const [place, setPlace] = useState('all')
  const [results, setResults] = useState(new Map<string, string>())
  const [pending, setPending] = useState('')
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])
  useEffect(() => {
    if (pending && (!access.managed || !covers(access, pending))) {
      active.current?.abort()
      active.current = null
      setPending('')
    }
  }, [access, pending])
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

  async function verify(url: string, exact: boolean) {
    if (active.current || !nativeApp || !access.managed || !covers(access, url)) return
    const controller = new AbortController()
    active.current = controller
    setPending(url)
    const result = await checkLink(url, exact, () =>
      chrome.permissions.contains({ origins: [new URL(url).origin + '/*'] }), controller.signal)
    if (!controller.signal.aborted) {
      setResults(previous => new Map(previous).set(url, result))
      setPending('')
      active.current = null
    }
  }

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
    <p className="text-sm">Adresy jsou bez parametrů a fragmentů. V rozšíření lze jednotlivě ověřit vybrané veřejné stránky O2 s již povoleným přístupem.
      Kontrola HEAD nepoužívá přihlášení ani nenásleduje přesměrování. Neověřený odkaz může fungovat.</p>
    {['internal','external'].filter(type => kind === 'all' || kind === type).map(type => {
      const group = rows.filter(row => row.type === type)
      return <div key={type}>
        <h3 className="font-semibold">{type === 'internal' ? 'Interní' : 'Externí'} odkazy ({group.length})</h3>
        <ul className="divide-y">{group.map(({ url, i, details, location }) => {
          const exact = details?.exact === true && details.url === url
          const eligible = exact && publicPage(url) && nativeApp && access.managed && covers(access, url)
          return <li key={i} className="space-y-1 py-2">
            <p className="[overflow-wrap:anywhere]">{url}</p>
            <p className="text-sm">{places[location]} · {details?.anchor || 'Bez textu'} {details?.rel && 'rel=' + details.rel} {details?.target && 'target=' + details.target}</p>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {eligible && <button type="button" className="nav-item border disabled:opacity-50" disabled={!!pending}
                aria-label={'Ověřit dostupnost ' + url} onClick={() => verify(url, exact)}>Ověřit dostupnost</button>}
              <span role="status">{eligible && pending === url ? 'Ověřuji…' : (eligible && results.get(url)) || 'Neověřeno'}</span>
            </div>
          </li>
        })}</ul>
      </div>
    })}
  </>
}

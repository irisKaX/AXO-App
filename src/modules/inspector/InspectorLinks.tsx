import { useState } from 'react'
import type { PageMetadata } from '../../core/bridge/bridge'
import { fromControl } from '../preflight/Actions'
import { linkTarget, type LiveSource } from '../xray/locate'
import { HtmlEvidence, ShowOnPage } from './HtmlEvidence'
import { LinkTable } from './LinkTable'
import { linkRows, type LinkData } from './linkAnalysis'

/** #94 I6: every link with CTA classification, and every other button, as facts. AXO never activates them. */
export function InspectorLinks({ data, live, item }: { data: LinkData & Pick<PageMetadata, 'controls'>; live?: LiveSource; item?: string }) {
  // #53: keep availability checks separate until Web Brain provides shared verification.
  return <div className="space-y-6">
    <LinkTable linked={item?.startsWith('link:') ? Number(item.slice(5)) : undefined} data={data} rows={linkRows(data)} issue={item?.startsWith('issue:') ? item.slice(6) : undefined} actions={({ url, index, detail, display }) => {
      const target = live && url && detail ? linkTarget(data.linkDetails, index, live.locator) : undefined
      if (!target) return <p>Živý prvek pro zvýraznění a HTML důkaz není k dispozici.</p>
      return <>
        <div className="flex flex-wrap items-center gap-3">
          <ShowOnPage live={live} target={target} label={detail?.anchor || display} />
        </div>
        <HtmlEvidence key={live?.locator} live={live} target={target} />
      </>
    }} />
    <Controls controls={data.controls} unnamed={item === 'control:unnamed'} />
  </div>
}

/** `unnamed` (#94 P3): from the Preflight finding, only buttons without a name, global and hidden ones included. */
function Controls({ controls, unnamed: requested }: { controls?: PageMetadata['controls']; unnamed?: boolean }) {
  const [everywhere, setEverywhere] = useState(!!requested)
  const [unnamed, setUnnamed] = useState(!!requested)
  const [query, setQuery] = useState('')
  if (!controls) return <section aria-label="Ostatní tlačítka" className="space-y-1 text-sm">
    <h3 className="font-semibold">Ostatní tlačítka</h3><p>Tlačítka nejsou v této evidenci dostupná. Spusťte analýzu otevřené stránky.</p></section>
  const items = controls.map((control,index) => ({...fromControl(control), index}))
  const q = query.trim().toLowerCase()
  const shown = items.filter(i => (everywhere || (!i.global && !i.hidden)) && (!unnamed || i.issues.length > 0) && (!q || i.search.includes(q)))
  return <section aria-label="Ostatní tlačítka" className="space-y-2 text-sm">
    <h3 className="font-semibold">Ostatní tlačítka · {items.length}</h3>
    <div className="flex flex-wrap items-end gap-3">
      <label className="grid min-w-0 grow gap-1">Hledat v tlačítkách
        <input type="search" className="ui-field" placeholder="Název, CMS ID" value={query} onChange={e => setQuery(e.target.value)} /></label>
      <label><input type="checkbox" checked={everywhere} onChange={e => setEverywhere(e.target.checked)} /> Včetně globálních a skrytých</label>
      <label><input type="checkbox" checked={unnamed} onChange={e => setUnnamed(e.target.checked)} /> Jen bez doloženého názvu</label>
    </div>
    <p role="status" className="text-xs" {...(requested && unnamed ? { 'data-item': 'control:unnamed', tabIndex: -1 } : {})}>Zobrazeno {shown.length} z {items.length} · {everywhere ? 'celá stránka' : 'obsah stránky, viditelné'}{unnamed ? ' · jen bez doloženého názvu' : ''}</p>
    {!shown.length ? <p>Filtru neodpovídá žádné tlačítko.</p> : <ul className="divide-y divide-border">
      {shown.map((item, i) => <li key={i} className="py-1.5" data-control="" data-item={'control:' + item.index}>
        <p><b>{item.name}</b> · {item.type}</p>
        <p className="text-muted-foreground">{item.place} · {item.target}{item.hidden ? ' · skryté' : ''}{item.issues.length ? ' · ' + item.issues.join(' · ') : ''}</p>
      </li>)}
    </ul>}
    <p className="text-xs text-muted-foreground">AXO neaktivuje ovládací prvky ani neodesílá formuláře. Funkci akcí ověřuje ruční kontrola v Preflightu.</p>
  </section>
}

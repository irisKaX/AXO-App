import { useState, type ReactNode } from 'react'
import type { PageMetadata } from '../../core/bridge/bridge'
import type { PageEvidence } from '../../core/collector/collector'
import type { cmsAssets } from '../../core/collector/relevance'
import { Copy } from './InspectorMetadata'

type Component = NonNullable<PageMetadata['components']>[number]
const kinds = { real: 'ID ze zdroje', derived: 'odvozeno AXO, není CMS ID', unknown: 'ID nedostupné' } as const
const sources: Record<string, string> = {
  'element-id': 'atribut prvku', 'tracking-id': 'analytické ID', 'module-position': 'pozice v modulu', 'meta-lbxid': 'meta značka stránky',
  url: 'adresa souboru', 'url-path': 'cesta adresy', 'url-query': 'parametr adresy',
}
const source = (value: string) => sources[value] ? sources[value] + ' (' + value + ')' : value

function describe(c: Component) {
  return [c.type || 'typ nezjištěn', c.id ?? 'ID nedostupné', kinds[c.kind] ?? c.kind, 'zdroj · ' + source(c.source),
    c.tracking && c.source !== 'tracking-id' && 'tracking ' + c.tracking + ' (není CMS ID)',
    c.reference && 'načítá obsah ' + c.reference + ' (odkaz)'].filter(Boolean).join(' · ')
}

/**
 * #94 I12: components as a tree of their real CMS identities. Identities AXO derived (position in a module) are
 * folded under their parent with a count, available on demand; derived identity is never presented as a CMS ID.
 */
export function InspectorComponents({ components, complete }: { components?: Component[]; complete: boolean }) {
  const [derived, showDerived] = useState(false)
  const [query, setQuery] = useState('')
  if (!components?.length) return <p>{components && complete ? 'Ve sběru nejsou rozpoznané komponenty.' : 'Evidence komponent není pro tento sběr dostupná.'}</p>
  const children = new Map<number, number[]>()
  const roots: number[] = []
  components.forEach((c, i) => {
    const parent = c.parentIndex
    if (parent !== undefined && parent !== i && components[parent]) children.set(parent, [...children.get(parent) ?? [], i])
    else roots.push(i)
  })
  const count = (kind: Component['kind']) => components.filter(c => c.kind === kind).length
  const q = query.trim().toLowerCase()
  const visible = (c: Component) => derived || c.kind !== 'derived'
  // Derived descendants of a shown node that are folded away, counted at the nearest shown ancestor.
  const folded = (i: number): number => (children.get(i) ?? []).reduce((n, c) => n + (visible(components[c]) ? 0 : 1 + folded(c)), 0)
  function nodes(indexes: number[], depth: number): ReactNode[] {
    return indexes.flatMap(i => {
      const c = components![i]
      const kids = children.get(i) ?? []
      if (!visible(c)) return nodes(kids, depth)
      const hidden = folded(i)
      return [<li key={i} data-component={c.kind} style={{ paddingInlineStart: depth * 14 }} className="py-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className={c.kind === 'real' ? 'font-medium' : ''}>{describe(c)}</span>
          {c.kind === 'real' && c.id && <Copy label={'ID ' + c.id} value={c.id} />}
          {hidden > 0 && <span className="text-xs text-muted-foreground">+ odvozené · {hidden}</span>}
        </div>
      </li>, ...nodes(kids, depth + 1)]
    })
  }
  const matches = q ? components.filter(c => [c.id, c.type, c.tracking, c.reference].some(v => v?.toLowerCase().includes(q))) : []
  return <div className="space-y-3 text-sm">
    <p>Komponenty celkem · {components.length} · se skutečným ID · {count('real')} · odvozené AXO · {count('derived')} · bez ID · {count('unknown')}{!complete && ' · částečná data'}</p>
    <div className="inspector-filters flex flex-wrap items-end gap-3">
      <label className="grid min-w-0 grow gap-1">Hledat komponentu
        <input type="search" className="ui-field" placeholder="ID, typ, tracking" value={query} onChange={e => setQuery(e.target.value)} /></label>
      <label><input type="checkbox" checked={derived} onChange={e => showDerived(e.target.checked)} /> Zobrazit odvozené identity ({count('derived')})</label>
    </div>
    {q ? <>
      <p role="status" className="text-xs">Nalezeno {matches.length}</p>
      <ul className="divide-y divide-border">{matches.map((c, i) => <li key={i} className="py-1">{describe(c)}</li>)}</ul>
    </> : <ul aria-label="Strom komponent" className="divide-y divide-border">{nodes(roots, 0)}</ul>}
    <p className="text-xs text-muted-foreground">Odvozenou identitu sestavuje AXO z pozice prvku v modulu; nejde o CMS ID. Tracking a odkazy na načítaný obsah nejsou identitou prvku.</p>
  </div>
}

/** #94 I12: image assets of the capture and their occurrences, then real CMS IDs of the page and its components (#30). */
export function InspectorAssets({ assets, occurrences, components, ids }: {
  assets?: PageEvidence['assets']; occurrences?: { assetId: string; ordinal: number; kind?: string; alt?: string | null }[]
  components?: Component[]; ids: ReturnType<typeof cmsAssets>
}) {
  const own = components?.find(c => c.type === 'page' && c.kind === 'real')
  return <div className="space-y-4 text-sm">
    {/* The same total as the X-Ray side panel: image assets and real component CMS IDs. */}
    {occurrences && assets && <p data-assets-total="">Assety · {assets.length + ids.size} · obrázky · {assets.length} · CMS ID komponent a sekcí · {ids.size}</p>}
    {occurrences && assets ? <section aria-label="Assety obrázků" className="space-y-1">
      <h3 className="font-semibold">Assety obrázků · {assets.length}</h3>
      <p className="text-xs text-muted-foreground">Asset je jeden soubor; výskyty jsou jeho použití na stránce.</p>
      <ul className="divide-y divide-border">{assets.map(a => {
        const uses = occurrences.filter(o => o.assetId === a.id)
        return <li key={a.id} className="py-1"><details>
          <summary className="cursor-pointer [overflow-wrap:anywhere]">{a.key} · {a.identity === 'real' ? 'ID ze zdroje' : 'odvozená URL'} · zdroj · {source(a.identitySource)} · výskyty · {uses.length}</summary>
          <ul className="mt-1 space-y-0.5 pl-4">{uses.map(o =>
            <li key={o.ordinal}>Výskyt {o.ordinal + 1} · {o.kind === 'background' ? 'pozadí CSS' : 'ALT ' + (o.alt ?? 'chybí')}</li>)}</ul>
        </details></li>
      })}</ul>
    </section> : <p>Seznam assetů pro tento sběr není dostupný.</p>}
    <section aria-label="CMS ID" className="space-y-1">
      <h3 className="font-semibold">CMS ID</h3>
      {!components ? <p>Evidence CMS ID komponent není pro tento sběr dostupná.</p> : <>
        <p className="flex flex-wrap items-center gap-2">ID stránky v CMS · {own ? own.id + ' · ID ze zdroje · ' + source(own.source) : 've sběru nedostupné'}
          {own?.id && <Copy label="ID stránky" value={own.id} />}</p>
        {!ids.size ? <p>Komponenty ani sekce nenesou ve sběru skutečné CMS ID.</p> : <>
          <p>CMS ID komponent a sekcí · {ids.size}</p>
          <ul className="divide-y divide-border">{Array.from(ids, ([id, c]) =>
            <li key={id} className="flex flex-wrap items-baseline gap-x-2 py-1">{id} · {c.type === 'module' ? 'sekce (modul)' : 'komponenta ' + (c.type ?? '—')} · ID ze zdroje · {c.source}{c.count > 1 ? ' · výskytů ' + c.count : ''}
              <Copy label={'ID ' + id} value={id} /></li>)}</ul>
        </>}
      </>}
    </section>
  </div>
}

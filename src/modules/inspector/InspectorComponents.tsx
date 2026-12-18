import { Fragment, useState } from 'react'
import { ChevronDown, ChevronRight, ImageIcon, LayoutTemplate, Search } from 'lucide-react'
import type { OccurrenceRecord } from '../../core/data/database'
import type { PageMetadata } from '../../core/bridge/bridge'
import type { PageEvidence } from '../../core/collector/collector'
import type { cmsAssets } from '../../core/collector/relevance'
import { CopyIcon } from './InspectorMetadata'
import { useSectionSummary } from './summary'

type Component = NonNullable<PageMetadata['components']>[number]
const kinds = { real: 'ID ze zdroje', derived: 'odvozeno AXO, není CMS ID', unknown: 'ID nedostupné' } as const
const sources: Record<string, string> = {
  'element-id': 'atribut prvku', 'tracking-id': 'analytické ID', 'module-position': 'pozice v modulu', 'meta-lbxid': 'meta značka stránky',
  url: 'adresa souboru', 'url-path': 'cesta adresy', 'url-query': 'parametr adresy',
}
const source = (value: string) => sources[value] ? sources[value] + ' (' + value + ')' : value

export function describe(c: Component) {
  return [c.type || 'typ nezjištěn', c.id ?? 'ID nedostupné', kinds[c.kind] ?? c.kind, 'zdroj · ' + source(c.source),
    c.tracking && c.source !== 'tracking-id' && 'tracking ' + c.tracking + ' (není CMS ID)',
    c.reference && 'načítá obsah ' + c.reference + ' (odkaz)'].filter(Boolean).join(' · ')
}

type Row = { key: string; kind: 'image' | 'component'; name: string; id?: string; idNote: string; type: string; place: string; count: number
  thumbnail?: string; uses: { ordinal?: number; label: string; note?: string; component?: string }[]; images?: { name: string; count: number }[] }
const bare = (address: string) => address.split(/[?#]/)[0]
const filters = { all: 'Vše', image: 'Obrázky', component: 'Komponenty a sekce' }

/**
 * #94 I12 Basic UI: image assets (in the order of their first use on the page) and the real CMS IDs of components and
 * sections as one table with thumbnail or icon, name or ALT, CMS ID with copy, type, place and occurrences; the uses of a
 * row open beneath it. The totals are the X-Ray side panel's: image assets plus real component CMS IDs (#30).
 */
export function InspectorAssets({ assets, occurrences, components, ids, previews = [], linking = false }: {
  /** #94 I12: the capture linked images to components (absent in older captures). */
  linking?: boolean
  /** Addresses of the live capture's images; a stored asset address carries no rendition query. */
  previews?: string[]
  assets?: PageEvidence['assets']; occurrences?: OccurrenceRecord[]; components?: Component[]; ids: ReturnType<typeof cmsAssets>
}) {
  const [filter, setFilter] = useState<keyof typeof filters>('all')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(new Set<string>())
  const [failed, setFailed] = useState(new Set<string>())
  const own = components?.find(c => c.type === 'page' && c.kind === 'real')
  // #94 I12: the component of an occurrence is the one the Collector recorded (0.6.25+); older records have none.
  const typeOf = (id: string) => { const c = components?.find(x => x.kind === 'real' && x.id === id); return c?.type === 'module' ? 'sekce' : c?.type }
  // A capture that linked images claims no component only where it read the whole chain; an older one claims nothing.
  const linked = linking || !!occurrences?.some(o => o.component || o.componentUnverified)
  const unverified = occurrences?.filter(o => o.componentUnverified).length ?? 0
  const images: Row[] = assets && occurrences ? assets.map(a => {
    const uses = occurrences.filter(o => o.assetId === a.id).sort((x, y) => x.position - y.position)
    const alt = uses.find(o => o.alt?.trim())?.alt
    const file = (() => { try { return decodeURIComponent(new URL(a.url).pathname.split('/').pop() || '') } catch { return '' } })()
    return { key: a.id, kind: 'image' as const, name: alt || file || a.key, id: a.identity === 'real' ? a.key : undefined,
      idNote: a.identity === 'real' ? 'ID ze zdroje · ' + source(a.identitySource) : 'Odvozeno z adresy, není CMS ID', type: 'Obrázek',
      place: uses.some(o => !o.global) ? 'Obsah stránky' : 'Globální prvek', count: uses.length, thumbnail: previews.find(p => bare(p) === bare(a.url)) ?? a.url, first: uses[0]?.position ?? Infinity,
      uses: uses.map(o => ({ ordinal: o.ordinal, component: o.component, label: o.kind === 'background' ? 'Pozadí CSS' : 'ALT · ' + (o.alt === null ? 'chybí' : o.alt || 'prázdný'),
        note: [o.component ? 'v komponentě ' + o.component + (typeOf(o.component) ? ' (' + typeOf(o.component) + ')' : '') : o.componentUnverified ? 'komponenta neověřena (sběr zkrácen)' : linked ? 'mimo komponentu s CMS ID' : '', o.visible === false ? 'skrytý' : o.visible ? 'viditelný' : '', o.width && o.height ? o.width + ' × ' + o.height + ' px' : '', o.variant ? 'varianta ' + o.variant : ''].filter(Boolean).join(' · ') })) }
  }).sort((a, b) => a.first - b.first) : []
  const parts: Row[] = Array.from(ids, ([id, c]) => {
    const matching = components?.filter(x => x.kind === 'real' && x.id === id) ?? []
    return { key: 'c:' + id, kind: 'component' as const, name: c.type === 'module' ? 'Sekce (modul)' : 'Komponenta ' + (c.type ?? '—'), id,
      idNote: 'ID ze zdroje · ' + source(c.source), type: c.type === 'module' ? 'Sekce' : 'Komponenta', place: matching.some(x => !x.global) ? 'Obsah stránky' : 'Globální prvek',
      count: c.count, uses: matching.map(x => ({ label: describe(x) })),
      images: images.flatMap(image => { const count = image.uses.filter(u => u.component === id).length; return count ? [{ name: image.name, count }] : [] }) }
  })
  const needle = query.trim().toLocaleLowerCase('cs')
  const rows = [...(filter !== 'component' ? images : []), ...(filter !== 'image' ? parts : [])]
    .filter(r => !needle || [r.name, r.id, r.type, ...r.uses.map(u => u.label)].some(v => v?.toLocaleLowerCase('cs').includes(needle)))
  useSectionSummary('Pořadí na stránce' + (own?.id ? ' · ID stránky ' + own.id : ''))
  const toggle = (key: string) => { const next = new Set(open); if (next.has(key)) next.delete(key); else next.add(key); setOpen(next) }
  if (!assets || !occurrences) return <p>Seznam assetů pro tento sběr není dostupný.</p>
  return <div className="space-y-3 text-sm" data-assets="">
    <div className="inspector-filters space-y-3">
      {/* The same total as the X-Ray side panel: image assets and real component CMS IDs. */}
      <div role="group" aria-label="Počty assetů · filtr" className="grid grid-cols-3 gap-2" data-assets-total="">
        {(Object.keys(filters) as (keyof typeof filters)[]).map(key => <button key={key} type="button" className="stat-filter" aria-pressed={filter === key}
          onClick={() => setFilter(key)}><span>{filters[key]}</span><b>{key === 'all' ? images.length + parts.length : key === 'image' ? images.length : parts.length}</b></button>)}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="search-field"><Search className="size-4" aria-hidden />
          <input type="search" className="ui-field" placeholder="ID, název nebo ALT…" aria-label="Hledat v assetech" value={query} onChange={e => setQuery(e.target.value)} /></label>
        <span className="ms-auto flex items-center gap-2 text-xs text-muted-foreground">ID stránky v CMS · {own?.id ? <><span className="font-mono text-foreground">{own.id}</span><CopyIcon label="ID stránky" value={own.id} /></> : 've sběru nedostupné'}</span>
      </div>
    </div>
    {!rows.length ? <p>{needle ? 'Hledání neodpovídá žádný asset.' : 'Ve sběru nejsou žádné assety.'}</p> :
      <table className="link-table" aria-label="Assety">
        <thead><tr><th>Asset</th><th className="w-36">CMS ID</th><th className="w-28">Typ</th><th className="w-36">Umístění na stránce</th><th className="w-20 text-right">Výskyty</th><th className="w-12" /></tr></thead>
        <tbody>{rows.map(row => { const expanded = open.has(row.key)
          return <Fragment key={row.key}>
            <tr data-asset={row.kind} className={expanded ? 'link-group-open' : ''}>
              <td className="py-2 pe-3"><span className="flex min-w-0 items-center gap-3">
                {row.thumbnail && !failed.has(row.key) ? <img src={row.thumbnail} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(f => new Set(f).add(row.key))} className="size-9 flex-none rounded border border-border bg-muted object-cover" />
                  : <span className="grid size-9 flex-none place-items-center rounded border border-border bg-muted">{row.kind === 'image' ? <ImageIcon className="size-4" aria-hidden /> : <LayoutTemplate className="size-4" aria-hidden />}</span>}
                <span className="truncate font-medium" title={row.name}>{row.name}</span></span></td>
              <td>{row.id ? <span className="flex items-center gap-1 font-mono text-xs">{row.id}<CopyIcon label={'CMS ID ' + row.id} value={row.id} /></span>
                : <span className="text-xs text-muted-foreground" title={row.idNote}>—</span>}</td>
              <td><span className="type-badge">{row.type}</span></td>
              <td className="text-muted-foreground">{row.place}</td>
              <td className="text-right tabular-nums">{row.count}×</td>
              <td className="pe-1 text-right"><button type="button" className="icon-button" aria-expanded={expanded} aria-label={(expanded ? 'Sbalit použití ' : 'Rozbalit použití ') + row.name}
                onClick={() => toggle(row.key)}>{expanded ? <ChevronDown className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}</button></td>
            </tr>
            {expanded && <tr><td colSpan={6} className="link-detail">
              <p className="mb-1 flex flex-wrap items-center gap-2 text-xs"><span className="font-medium uppercase tracking-wide text-muted-foreground">Použití na stránce · {row.uses.length} {row.uses.length === 1 ? 'výskyt' : row.uses.length < 5 ? 'výskyty' : 'výskytů'}</span>
                <span className="ms-auto text-muted-foreground">{row.kind === 'image' ? 'CMS ID obrázku' : 'ID komponenty'} · {row.id ?? row.idNote}</span></p>
              <ol className="divide-y divide-border">{row.uses.map((use, n) => <li key={n} className="flex flex-wrap gap-x-2 py-1.5 text-xs">
                <span className="font-mono text-muted-foreground">{use.ordinal !== undefined ? 'Výskyt ' + (use.ordinal + 1) : (n + 1) + '.'}</span><span className="font-medium">{use.label}</span>{use.note && <span className="text-muted-foreground">· {use.note}</span>}</li>)}</ol>
              {row.kind === 'component' && linked && <div className="mt-2 text-xs" data-component-images="">
                <p className="font-medium uppercase tracking-wide text-muted-foreground">Obrázky v komponentě · {row.images?.length ?? 0}</p>
                {row.images?.length ? <ul className="divide-y divide-border">{row.images.map((image, n) => <li key={n} className="flex gap-2 py-1.5">
                  <ImageIcon className="size-3.5 flex-none text-muted-foreground" aria-hidden /><span className="min-w-0 truncate" title={image.name}>{image.name}</span>
                  <span className="ms-auto tabular-nums text-muted-foreground">{image.count}×</span></li>)}</ul>
                  : <p className="py-1.5 text-muted-foreground">Žádný obrázek není v této komponentě přímo ani v jejích částech bez vlastního CMS ID.</p>}
                {unverified > 0 && <p className="py-1.5 text-muted-foreground">{unverified} {unverified === 1 ? 'výskyt obrázku nelze' : unverified < 5 ? 'výskyty obrázků nelze' : 'výskytů obrázků nelze'} přiřadit, sběr komponent byl zkrácen.</p>}
              </div>}
            </td></tr>}
          </Fragment> })}</tbody>
      </table>}
    <p className="text-xs text-muted-foreground">Asset je jeden soubor nebo jedno CMS ID; výskyty jsou jeho použití na stránce. Obrázky jsou v pořadí prvního výskytu, komponenty a sekce v pořadí v DOM.
      {linked ? 'U obrázku je komponenta s CMS ID, která ho na stránce obsahuje (nejbližší nadřazená)' + (unverified ? '; u zkráceného sběru je vazba neověřená' : '') + '. '
        : components?.length ? 'Tento starší sběr vazbu obrázku na komponentu neobsahuje, doplní ji nová analýza. ' : ''}Odvozenou identitu (z adresy nebo pozice v modulu) AXO nevydává za CMS ID.</p>
  </div>
}

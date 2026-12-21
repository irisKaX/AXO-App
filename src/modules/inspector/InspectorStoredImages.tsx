import { useEffect, useMemo, useRef, useState } from 'react'
import { CircleAlert, EyeOff, History, Image, Layers, RefreshCw, TextCursorInput, X } from 'lucide-react'
import type { AssetRecord, OccurrenceRecord } from '../../core/data/database'

type Occurrence = Pick<OccurrenceRecord, 'assetId' | 'position' | 'kind' | 'alt' | 'visible' | 'width' | 'height' | 'renderedWidth' | 'renderedHeight' | 'loading' | 'component' | 'componentUnverified' | 'variant'>
type Image = { id: string; url?: string; src?: string; name: string; occurrences: Occurrence[] }

// The stored address is the asset's, without the rendition. Only the O2 adapter records a variant
// (its `field` parameter), so the preview asks for the rendition the page used.
function previewOf(url: string | undefined, variant: string | undefined) {
  if (!url || !variant) return url
  try {
    const address = new URL(url)
    if (address.searchParams.has('field')) return url
    address.searchParams.set('field', variant)
    return address.href
  } catch { return url }
}

const filters = {
  all: 'Assety v obsahu', noAlt: 'Bez ALT', emptyAlt: 'Prázdný ALT', background: 'Pozadí CSS', hidden: 'Skryté',
} as const
type Filter = keyof typeof filters
const icons = { all: Image, noAlt: CircleAlert, emptyAlt: TextCursorInput, background: Layers, hidden: EyeOff }
const tests: Record<Exclude<Filter, 'all'>, (o: Occurrence) => boolean> = {
  // A CSS background has no ALT attribute at all; it is never counted as missing one (#94 Iris 18. 12.).
  noAlt: o => o.kind !== 'background' && o.alt == null,
  emptyAlt: o => o.kind !== 'background' && o.alt != null && !o.alt.trim(),
  background: o => o.kind === 'background',
  hidden: o => o.visible === false,
}

function nameOf(url?: string) {
  if (!url) return 'Bez doložené adresy'
  try {
    const segment = new URL(url).pathname.split('/').filter(Boolean).pop()
    return segment ? decodeURIComponent(segment) : new URL(url).hostname
  } catch { return url }
}
const size = (w?: number, h?: number) => w && h ? `${Math.round(w)} × ${Math.round(h)}` : undefined
export const altText = (o: Pick<Occurrence, 'kind' | 'alt'>) => o.kind === 'background' ? 'nepoužívá se (pozadí CSS)' : o.alt == null ? 'chybí' : o.alt.trim() ? '„' + o.alt + '“' : 'prázdný'

function Preview({ image }: { image: Image }) {
  const [failed, setFailed] = useState(false)
  return image.src && !failed
    ? <img src={image.src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} className="size-full object-contain" />
    : <span className="grid size-full place-items-center p-2 text-center text-xs text-muted-foreground">{image.url ? 'Náhled se z adresy nenačetl' : 'Adresa nebyla uložena'}</span>
}

/**
 * #94 Iris 18. 12.: the images of a stored capture as a gallery. It shows what the capture stored (address, ALT,
 * dimensions, visibility, the order of the uses and their component) and says plainly what it cannot: the preview is
 * loaded from the address today, format, file size and the work with files need a current analysis.
 */
export function InspectorStoredImages({ assets, occurrences, at, analyze, reading, total, urlCount }: {
  total?: number; urlCount?: number
  assets: Pick<AssetRecord, 'id' | 'url'>[]; occurrences: Occurrence[]; at: number; analyze?: () => void; reading?: boolean
}) {
  const [filter, setFilter] = useState<Filter>('all')
  const [open, setOpen] = useState<string>()
  const images = useMemo(() => {
    const byId = new Map<string, Image>()
    const addresses = new Map(assets.map(a => [a.id, a.url]))
    for (const o of [...occurrences].sort((a, b) => a.position - b.position)) {
      const image = byId.get(o.assetId)
      if (image) { image.occurrences.push(o); continue }
      const url = addresses.get(o.assetId)
      byId.set(o.assetId, { id: o.assetId, url, src: previewOf(url, o.variant), name: nameOf(url), occurrences: [o] })
    }
    return [...byId.values()]
  }, [assets, occurrences])
  const count = (f: Filter) => f === 'all' ? images.length : images.filter(i => i.occurrences.some(tests[f])).length
  const listed = filter === 'all' ? images : images.filter(i => i.occurrences.some(tests[filter]))
  const current = listed.find(i => i.id === open)
  const detail = useRef<HTMLElement>(null)
  useEffect(() => {
    if (current && detail.current && getComputedStyle(detail.current).position !== 'sticky')
      detail.current.scrollIntoView({ block: 'start' })
  }, [current])
  const shown = (i: Image) => (filter === 'all' ? undefined : i.occurrences.find(tests[filter])) ?? i.occurrences.find(o => o.visible !== false) ?? i.occurrences[0]
  return <section className="space-y-3" aria-label="Obrázky uloženého sběru" data-stored-images=""
    onKeyDown={event => { if (event.key === 'Escape' && current) setOpen(undefined) }}>
    <div className="stored-note" role="note">
      <History className="mt-0.5 size-4 flex-none" aria-hidden />
      <div className="min-w-0 space-y-1 text-sm">
        <p><b className="font-semibold">Uložený sběr · {new Date(at).toLocaleString('cs')}</b></p>
        <p className="text-muted-foreground">V obsahu · assety · {images.length} · unikátní URL při sběru · {urlCount ?? 'nezjištěno'} · uložené výskyty · {occurrences.length}
          {total !== undefined && ` · výskyty na celé stránce · ${total}`}.</p>
        <p className="text-muted-foreground">Filtry počítají assety s odpovídajícím výskytem. Dnešní náhledy se mohou od sběru lišit. Formát, velikost souboru, stažení a úpravy zpřístupní nová analýza.</p>
      </div>
      {analyze && <button type="button" className="ui-button ui-button-sm flex-none" disabled={reading} onClick={analyze}><RefreshCw className="size-4" aria-hidden />{reading ? 'Probíhá analýza…' : 'Analyzovat znovu'}</button>}
    </div>
    <div className="inspector-filters">
      <div role="group" aria-label="Počty obrázků · filtr" className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
        {(Object.keys(filters) as Filter[]).map(f => {
          const Icon = icons[f]
          return <button key={f} type="button" className="stat-filter" aria-pressed={filter === f} disabled={f !== 'all' && !count(f)}
          onClick={() => { setFilter(filter === f && f !== 'all' ? 'all' : f); setOpen(undefined) }}><span><Icon aria-hidden />{filters[f]}</span><b>{count(f)}</b></button> })}
      </div>
    </div>
    {!listed.length ? <p>{images.length ? 'Filtru neodpovídá žádný obrázek.' : 'Sběr neobsahuje žádné obrázky v obsahu stránky.'}</p>
      : <div className={current ? 'image-split' : undefined}>
        <div className={'image-grid' + (current ? ' image-grid-narrow' : '')}>
          {listed.map(image => { const o = shown(image)
            return <article key={image.id} className={'image-card' + (open === image.id ? ' image-card-selected' : '')} data-stored-image={image.url ?? ''}>
              <button type="button" className="image-card-open" aria-label={'Detail obrázku ' + image.name} aria-expanded={open === image.id} onClick={() => setOpen(open === image.id ? undefined : image.id)}>
                <span className="image-card-thumb"><Preview image={image} />
                  {image.occurrences.length > 1 && <span className="image-badge">{image.occurrences.length}×</span>}
                  {o.visible === false && <span className="image-badge image-badge-start" title="Skrytý"><EyeOff className="size-3" aria-hidden /><span className="sr-only">skrytý</span></span>}</span>
                <span className="block truncate px-2 pt-2 text-sm font-medium" title={image.name}>{image.name}</span>
                <span className="flex justify-between gap-2 px-2 pb-2 font-mono text-xs text-muted-foreground">
                  <span>{o.kind === 'background' ? 'Pozadí CSS' : size(o.width, o.height) ?? size(o.renderedWidth, o.renderedHeight) ?? 'Rozměry neuloženy'}</span>
                  <span className={o.kind !== 'background' && o.alt == null ? 'font-medium text-foreground' : ''}>{o.kind === 'background' ? '' : o.alt == null ? 'Bez ALT' : o.alt.trim() ? 'ALT' : 'Prázdný ALT'}</span></span>
              </button>
            </article> })}
        </div>
        {current && <aside ref={detail} className="image-detail" aria-label={'Detail obrázku ' + current.name} data-image-detail="">
          <header className="flex items-center gap-2">
            <h3 className="min-w-0 flex-1 truncate font-semibold" title={current.name}>{current.name}</h3>
            <button type="button" className="icon-button" aria-label="Zavřít detail" onClick={() => setOpen(undefined)}><X className="size-4" aria-hidden /></button>
          </header>
          <span className="image-detail-preview"><Preview key={current.id} image={current} /></span>
          <p className="break-all font-mono text-xs text-muted-foreground">{current.url ?? 'Adresa nebyla uložena'}</p>
          <section aria-label="Výskyty obrázku" className="space-y-1 text-sm">
            <h4 className="font-semibold">Výskyty v uloženém sběru · {current.occurrences.length}</h4>
            <ol className="divide-y divide-border">{current.occurrences.map((o, i) => <li key={i} className="space-y-0.5 py-1.5 text-xs">
              <p><b className="font-medium">#{i + 1}</b> · {o.visible === undefined ? 'viditelnost neznámá' : o.visible ? 'viditelný' : 'skrytý'} · ALT {altText(o)}</p>
              <p className="text-muted-foreground">{o.kind === 'background' ? 'Pozadí CSS' : 'Původní ' + (size(o.width, o.height) ?? 'neuloženo')} · vykreslené {size(o.renderedWidth, o.renderedHeight) ?? 'neuloženo'}
                {o.loading ? ' · ' + (o.loading === 'lazy' ? 'odložené načítání' : 'načítání ihned') : ''}
                {o.component ? ' · komponenta ' + o.component : o.componentUnverified ? ' · komponenta neověřena' : ''}</p>
            </li>)}</ol>
          </section>
        </aside>}
      </div>}
  </section>
}

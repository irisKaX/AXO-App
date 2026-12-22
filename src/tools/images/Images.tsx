import { createPortal } from 'react-dom'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Check, CheckSquare, CircleAlert, Eye, Image, Layers, TextCursorInput, Type, ChevronLeft, ChevronRight, Copy, Download, ExternalLink, EyeOff, FileArchive, LayoutGrid, List, Pencil, Search, Send, SlidersHorizontal, X } from 'lucide-react'
import { ImageLightbox } from './ImageLightbox'
import type { ImageMetadata, WebWorkspaceImage, WorkspaceImage } from '../../core/data/imageWorkspace'
import { presentTarget } from '../../core/collector/linkContext'
import { requestWebImage } from '../../core/bridge/webImageTransfer'
import { downloadImage, downloadZip, safeFilename, webpName } from '../../core/services/webp'

const field = 'ui-field min-w-0'

function dimensions(width?: number, height?: number) {
  return width === undefined || height === undefined
    ? 'Neznámé'
    : `${Number(width.toFixed(2))} × ${Number(height.toFixed(2))} px`
}

function exportName(image: WorkspaceImage, name: string | undefined, format: string) {
  const subtype = format.split('/')[1]
  const extension = ({ jpeg: 'jpg', 'svg+xml': 'svg', 'x-icon': 'ico', 'vnd.microsoft.icon': 'ico' } as Record<string, string>)[subtype]
    ?? subtype.replace(/[^a-z0-9]/g, '')
  const stem = name || image.original.name || 'obrazek'
  const originalExtension = image.original.name?.match(/\.[a-z0-9]{1,8}$/i)?.[0]
  const base = originalExtension && stem.toLowerCase().endsWith(originalExtension.toLowerCase())
    ? stem.slice(0, -originalExtension.length)
    : stem.replace(new RegExp(`\\.${extension}$`, 'i'), '')
  return safeFilename(base) + (extension ? `.${extension}` : '')
}

type Request = (index: number, mode: 'metadata' | 'file', signal: AbortSignal) =>
  ReturnType<typeof requestWebImage>

type Filter = 'visible' | 'hidden' | 'all' | 'noAlt' | 'emptyAlt' | 'background' | 'failed' | 'noSize' | 'noSource'
const filters = { visible: 'Viditelné obrázky', hidden: 'Skryté obrázky', all: 'Všechny obrázky',
  noAlt: 'Bez atributu ALT', emptyAlt: 'Prázdný ALT', background: 'Pozadí CSS',
  failed: 'Nenačtené', noSize: 'Bez zdrojových rozměrů', noSource: 'Bez doloženého zdroje' }
type Occurrence = WebWorkspaceImage['occurrences'][number]
/** #94 I7: facts of an occurrence that filter the list; an image matches when any of its occurrences does. */
const occurrenceFilters: Partial<Record<Filter, (o: Occurrence) => boolean>> = {
  noAlt: o => o.kind !== 'background' && o.alt === null,
  emptyAlt: o => o.kind !== 'background' && o.alt !== null && o.alt !== undefined && !o.alt.trim(),
  background: o => o.kind === 'background',
  // #94 re-review P3: the occurrences of the Preflight image findings, visible or hidden.
  failed: o => !!(o as { failed?: boolean }).failed,
  noSize: o => o.kind !== 'background' && (!o.width || !o.height),
}


function altLabel(alt?: string | null) {
  return alt === null ? 'Chybí' : alt || 'Prázdný'
}

function visibility(visible?: boolean) {
  return visible === undefined ? 'Neznámá' : visible ? 'Viditelný' : 'Skrytý'
}

type Info = Pick<ImageMetadata, 'format' | 'bytes'>
const formatNames: Record<string, string> = { jpeg: 'JPG', jpg: 'JPG', png: 'PNG', webp: 'WebP', gif: 'GIF', 'svg+xml': 'SVG', svg: 'SVG', avif: 'AVIF', 'x-icon': 'ICO', ico: 'ICO', bmp: 'BMP' }
/** #94 I7: the file format from Data Bridge, else from the address's extension; undefined when neither documents it. */
function formatOf(image: WebWorkspaceImage, info?: Info) {
  if (info?.format) return formatNames[info.format.split('/')[1]] ?? info.format.split('/')[1]?.toUpperCase()
  if (image.sourceUrl?.startsWith('data:')) return formatNames[image.sourceUrl.slice(11).split(/[;,]/)[0]]
  const extension = image.original.name?.match(/\.([a-z0-9]{2,5})$/i)?.[1].toLowerCase()
  return extension ? formatNames[extension] : undefined
}
function sizeLabel(bytes?: number) {
  return bytes === undefined ? 'Neznámá' : bytes < 1000 ? bytes + ' B' : Math.round(bytes / 1000).toLocaleString('cs-CZ') + ' kB'
}
const sizes = { small: 'Do 100 kB', medium: '100–500 kB', large: 'Nad 500 kB', unknown: 'Neznámá' }
function sizeOf(bytes?: number): keyof typeof sizes {
  return bytes === undefined ? 'unknown' : bytes < 100_000 ? 'small' : bytes <= 500_000 ? 'medium' : 'large'
}
const plural = (n: number, one: string, few: string, many: string) => n === 1 ? one : n > 1 && n < 5 ? few : many

/** The occurrence a card describes: the first matching the active filters, else the first visible one. */
function shownOccurrence(image: WebWorkspaceImage, view: { visibility: string; alt: string; extra?: Filter }) {
  const test = (o: Occurrence) => (view.visibility === 'all' || o.visible === (view.visibility === 'visible'))
    && (view.alt === 'all' || (view.alt === 'hasAlt' ? o.kind !== 'background' && !!o.alt?.trim() : occurrenceFilters[view.alt as Filter]?.(o) !== false))
    && (!view.extra || !occurrenceFilters[view.extra] || occurrenceFilters[view.extra]!(o))
  return image.occurrences.find(test) ?? image.occurrences.find(({ visible }) => visible) ?? image.occurrences[0]
}

/** Requests the file facts (format, size) of an image once its card is near the view. */
function useFileInfo(image: WebWorkspaceImage, request: Request | undefined, known: boolean, onInfo: (info: Info) => void) {
  const element = useRef<HTMLElement>(null)
  useEffect(() => {
    const node = element.current
    if (!node || !request || !image.sourceUrl || known) return
    const controller = new AbortController()
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      void request(image.captureIndex, 'metadata', controller.signal).then(({ format, bytes }) => onInfo({ format, bytes }), () => {})
    })
    observer.observe(node)
    return () => { observer.disconnect(); controller.abort() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [image.captureIndex, image.sourceUrl, request, known])
  return element
}

function Thumbnail({ image, alt, className }: { image: WebWorkspaceImage; alt: string; className: string }) {
  const [failed, setFailed] = useState(false)
  return image.sourceUrl && !failed
    ? <img src={image.sourceUrl} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} className={className} />
    : <span className={className + ' grid place-items-center p-2 text-center text-xs text-muted-foreground'}>{image.sourceUrl ? 'Náhled se nenačetl' : 'Bez zdrojové URL'}</span>
}

type CardProps = {
  inspector?: boolean
  address?: string
  image: WebWorkspaceImage
  occurrence: Occurrence
  info?: Info
  request?: Request
  onInfo: (info: Info) => void
  checked: boolean
  onCheck: (value: boolean) => void
  active: boolean
  onOpen: () => void
  busy: boolean
}

function ImageCard({ inspector, image, occurrence, info, request, onInfo, checked, onCheck, active, onOpen, busy }: CardProps) {
  const element = useFileInfo(image, request, !!info, onInfo)
  const name = image.original.name ?? 'Neznámý název'
  const format = formatOf(image, info)
  const width = occurrence.width, height = occurrence.height
  return <article ref={element} data-source={image.sourceUrl ?? ''} className={'image-card' + (checked || active ? ' image-card-selected' : '')} data-image-card="" aria-current={active || undefined}>
    <label className="image-card-check"><input type="checkbox" checked={checked} disabled={busy} aria-label={'Vybrat ' + name}
      onChange={event => onCheck(event.target.checked)} /></label>
    <button type="button" className="image-card-open" onClick={onOpen} aria-label={'Detail obrázku ' + name}>
      <span className="image-card-thumb"><Thumbnail image={image} alt={occurrence.kind === 'background' ? '' : occurrence.alt ?? ''} className="size-full object-contain" />
        {format && <span className="image-badge">{format}</span>}
        {occurrence.visible === false && <span className="image-badge image-badge-start" title="Skrytý"><EyeOff className="size-3" aria-hidden /><span className="sr-only">skrytý</span></span>}</span>
      <span className="block truncate px-2 pt-2 text-sm font-medium" title={name}>{name}</span>
      {inspector && occurrence.kind !== 'background' && occurrence.alt !== undefined && <span className="pi-image-alt" data-absent={occurrence.alt === null}>
        {occurrence.alt === null ? <CircleAlert aria-hidden /> : <Type aria-hidden />}
        <span className="truncate">{occurrence.alt === null ? 'Bez atributu ALT' : occurrence.alt.trim() || 'Prázdný ALT'}</span>
      </span>}
      <span className="flex justify-between gap-2 px-2 pb-2 font-mono text-xs text-muted-foreground">
        <span>{occurrence.kind === 'background' ? 'Pozadí CSS' : width && height ? `${width} × ${height}` : 'Rozměry neznámé'}</span><span>{info?.bytes !== undefined ? sizeLabel(info.bytes) : ''}</span></span>
    </button>
  </article>
}

function ImageListRow({ image, address, occurrence, info, request, onInfo, checked, onCheck, active, onOpen, busy }: CardProps) {
  const element = useFileInfo(image, request, !!info, onInfo)
  const name = image.original.name ?? 'Neznámý název'
  return <tr ref={element as never} data-image-card="" className={active ? 'image-row-active' : ''}>
    <td className="w-8 ps-2"><input type="checkbox" checked={checked} disabled={busy} aria-label={'Vybrat ' + name} onChange={event => onCheck(event.target.checked)} /></td>
    <td className="w-16 py-1.5"><Thumbnail image={image} alt="" className="h-10 w-14 rounded bg-muted object-contain" /></td>
    <td className="py-1.5 pe-3"><button type="button" className="block max-w-full truncate text-left font-medium underline-offset-2 hover:underline" onClick={onOpen}>{name}</button>
      <span className="block truncate font-mono text-xs text-muted-foreground">{image.sourceUrl?.startsWith('data:') ? 'Vložený obrázek (data:)' : address ?? 'Zdrojová URL nedostupná'}</span></td>
    <td className="w-16 text-xs">{formatOf(image, info) ?? '—'}</td>
    <td className="w-28 font-mono text-xs">{occurrence.width && occurrence.height ? `${occurrence.width} × ${occurrence.height}` : '—'}</td>
    <td className="w-20 text-xs">{info?.bytes !== undefined ? sizeLabel(info.bytes) : '—'}</td>
    <td className="w-40 truncate pe-2 text-xs">{occurrence.kind === 'background' ? 'Pozadí CSS' : 'ALT · ' + altLabel(occurrence.alt)}</td>
  </tr>
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return <div className="image-fact"><dt>{label}</dt><dd>{children}</dd></div>
}

function ImageDetail({ image, address, occurrence, info, position, total, name, onRename, busy, request, onClose, onMove, onDownload, onEdit, onCopy }: {
  address?: string; image: WebWorkspaceImage; occurrence: Occurrence; info?: Info; position: number; total: number; name: string; onRename: (value: string) => void
  busy: boolean; request?: Request; onClose: () => void; onMove: (step: number) => void; onDownload: () => void; onEdit: () => void; onCopy: () => void
}) {
  const inline = image.sourceUrl?.startsWith('data:')
  const title = image.original.name ?? 'Neznámý název'
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    close.current?.focus({ preventScroll: true })
    const detail = close.current?.closest<HTMLElement>('.pi-studio [data-image-detail]')
    if (detail && getComputedStyle(detail).position !== 'sticky') detail.scrollIntoView({ block: 'start' })
  }, [image.id])
  return <aside className="image-detail" aria-label={'Detail obrázku ' + title} data-image-detail="">
    <header className="flex items-center gap-2">
      <h3 className="min-w-0 flex-1 truncate font-semibold" title={title}>{title}</h3>
      <span className="text-xs text-muted-foreground">{position + 1} / {total}</span>
      <button type="button" className="icon-button" disabled={position === 0} aria-label="Předchozí obrázek" title="Předchozí obrázek (←)" onClick={() => onMove(-1)}><ChevronLeft className="size-4" aria-hidden /></button>
      <button type="button" className="icon-button" disabled={position === total - 1} aria-label="Další obrázek" title="Další obrázek (→)" onClick={() => onMove(1)}><ChevronRight className="size-4" aria-hidden /></button>
      <button ref={close} type="button" className="icon-button" aria-label="Zavřít detail" title="Zavřít (Esc)" onClick={onClose}><X className="size-4" aria-hidden /></button>
    </header>
    {image.sourceUrl
      ? <ImageLightbox src={image.sourceUrl} label={occurrence.alt || title}>
        <Thumbnail key={image.id} image={image} alt={occurrence.kind === 'background' ? '' : occurrence.alt ?? ''} className="image-detail-preview" /></ImageLightbox>
      : <span className="image-detail-preview grid place-items-center text-sm">Náhled není dostupný</span>}
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <button type="button" className="ui-button ui-button-sm ui-button-primary" disabled={busy || !request || !image.sourceUrl} onClick={onDownload}><Download className="size-4" aria-hidden />Stáhnout</button>
      <button type="button" className="ui-button ui-button-sm" disabled={busy || !request || !image.sourceUrl} onClick={onEdit}><SlidersHorizontal className="size-4" aria-hidden />Upravit</button>
      <button type="button" className="ui-button ui-button-sm" disabled={!address} onClick={onCopy}><Copy className="size-4" aria-hidden />Kopírovat URL</button>
      {image.sourceUrl && !inline ? <a className="ui-button ui-button-sm" href={image.sourceUrl} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-4" aria-hidden />Originál</a>
        : <button type="button" className="ui-button ui-button-sm" disabled title="Obrázek nemá samostatnou adresu"><ExternalLink className="size-4" aria-hidden />Originál</button>}
    </div>
    <dl className="image-facts">
      <Fact label="ALT">{occurrence.kind === 'background' ? 'Nepoužívá se (pozadí CSS)' : altLabel(occurrence.alt)}</Fact>
      <Fact label="Původní / vykreslené"><span className="font-mono">{dimensions(occurrence.width, occurrence.height)} · {dimensions(occurrence.renderedWidth, occurrence.renderedHeight)}</span></Fact>
      <Fact label="Formát">{formatOf(image, info) ?? 'Neznámý'}</Fact>
      <Fact label="Velikost souboru">{info?.bytes === undefined ? 'Neznámá' : `${sizeLabel(info.bytes)} (${info.bytes.toLocaleString('cs-CZ')} B)`}</Fact>
      <Fact label="Viditelnost">{visibility(occurrence.visible)}</Fact>
      <Fact label="Načítání">{occurrence.loading === 'lazy' ? 'Lazy (odložené)' : occurrence.loading === 'eager' ? 'Eager' : 'Neznámé'}</Fact>
      <Fact label="Umístění">{occurrence.global ? 'Globální prvek' : 'Obsah stránky'}</Fact>
      <Fact label="Zdrojová URL"><span className="break-all font-mono text-xs">{inline ? 'Vložený obrázek (data:)' : address ?? 'Nedostupná'}</span></Fact>
    </dl>
    <label className="grid gap-1 text-sm">Výstupní název
      <input className={field} value={name} disabled={busy} onChange={event => onRename(event.target.value)} /></label>
    <section aria-label="Výskyty obrázku" className="space-y-1 text-sm">
      <h4 className="font-semibold">Výskyty · {image.occurrences.length}</h4>
      <ol className="divide-y divide-border">
        {image.occurrences.map((entry, order) => <li key={order} data-item={'image:' + entry.index} className="py-1 text-xs">
          #{entry.number ?? order + 1} · {visibility(entry.visible)} · {entry.kind === 'background' ? 'Pozadí CSS' : 'ALT · ' + altLabel(entry.alt)} · {dimensions(entry.renderedWidth, entry.renderedHeight)}{entry.global ? ' · globální' : ''}
        </li>)}
      </ol>
    </section>
  </aside>
}

const visibilities = { all: 'Viditelnost: Vše', visible: 'Viditelné', hidden: 'Skryté' }
const alts = { all: 'ALT: Vše', hasAlt: 'S ALT', noAlt: 'Bez ALT', emptyAlt: 'Prázdný ALT', background: 'Pozadí CSS' }
const extras: Partial<Record<Filter, string>> = { failed: filters.failed, noSize: filters.noSize, noSource: filters.noSource }

/**
 * #94 I7 Basic UI: the gallery of the page's images. Statistics are filters; search, format, size, visibility and ALT
 * narrow the gallery or list; a selection is downloaded, sent to the WebP Konvertor or renamed together. The detail
 * opens beside the gallery (←/→ move, Esc closes). Quick Tools open the same gallery without the Inspector navigation.
 */
export function Images({ host, images, visibilityAvailable, request, onImport, onEdit }: {
  host: HTMLDivElement | null
  images: WebWorkspaceImage[]
  visibilityAvailable: boolean
  request?: Request
  onImport: (images: WorkspaceImage[], activate: boolean) => void
  onEdit: (image: WorkspaceImage) => void
}) {
  const [view, setView] = useState({ visibility: 'all', alt: 'all', extra: undefined as Filter | undefined, format: 'all', size: 'all', query: '' })
  const [layout, setLayout] = useState<'gallery' | 'list'>('gallery')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [names, setNames] = useState<Record<string, string>>({})
  const [prefix, setPrefix] = useState('')
  const [renaming, setRenaming] = useState(false)
  const [info, setInfo] = useState<Record<string, Info>>({})
  const [open, setOpen] = useState<string>()
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const galleryOffset = useRef<number | null>(null)
  const currentOperation = useRef<AbortController | null>(null)
  useEffect(() => () => currentOperation.current?.abort(), [])
  const remember = (id: string) => (facts: Info) => setInfo(previous => ({ ...previous, [id]: facts }))

  // The token is consumed by Inspector. Only its freshly verified occurrence may open a detail.
  const xray = host?.dataset.xray
  const exact = (image: WebWorkspaceImage) => image.occurrences.find(o => String(o.index) === xray)
  const target = xray ? images.find(image => exact(image))?.id : undefined
  useEffect(() => { if (xray !== undefined) setOpen(target) }, [host, xray, target])
  const address = (image: WebWorkspaceImage) => image.sourceUrl && xray !== undefined
    ? presentTarget(image.sourceUrl, document.baseURI) : image.sourceUrl

  // #94 P3: a Preflight finding opens the Inspector with the filter of its images.
  useEffect(() => {
    const requested = host?.dataset.filter as Filter | undefined
    if (!requested || !(requested in filters)) return
    // Each finding opens exactly its own filter, never combined with an earlier one.
    const clean: typeof view = { visibility: 'all', alt: 'all', extra: undefined, format: 'all', size: 'all', query: '' }
    setView({ ...clean, ...(requested === 'visible' || requested === 'hidden' ? { visibility: requested }
      : requested === 'noAlt' || requested === 'emptyAlt' || requested === 'background' ? { alt: requested }
      : requested === 'all' ? {} : { extra: requested }) })
    setSelected(new Set())
  }, [host])

  const has = (image: WebWorkspaceImage, test: (o: Occurrence) => boolean) => image.occurrences.some(test)
  const byVisibility = (key: string) => (image: WebWorkspaceImage) => key === 'all' || (visibilityAvailable && has(image, o => o.visible === (key === 'visible')))
  const byAlt = (key: string) => (image: WebWorkspaceImage) => key === 'all'
    || (key === 'hasAlt' ? has(image, o => o.kind !== 'background' && !!o.alt?.trim()) : has(image, occurrenceFilters[key as Filter]!))
  const byExtra = (key?: Filter) => (image: WebWorkspaceImage) => !key || (key === 'noSource' ? !image.sourceUrl : has(image, occurrenceFilters[key]!))
  const needle = view.query.trim().toLocaleLowerCase('cs')
  const listed = useMemo(() => images.filter(image => byVisibility(view.visibility)(image) && byAlt(view.alt)(image) && byExtra(view.extra)(image)
    && (view.format === 'all' || (formatOf(image, info[image.id]) ?? 'unknown') === view.format)
    && (view.size === 'all' || sizeOf(info[image.id]?.bytes) === view.size)
    && (!needle || [image.original.name, image.sourceUrl, ...image.occurrences.map(o => o.alt)].some(v => v?.toLocaleLowerCase('cs').includes(needle))))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  , [images, view, info, needle, visibilityAvailable])
  const formats = [...new Set(images.map(image => formatOf(image, info[image.id]) ?? 'unknown'))].sort()

  // Size and format filters need every file's facts, not just those of the cards seen so far.
  const needsInfo = view.size !== 'all' || view.format !== 'all'
  useEffect(() => {
    if (!needsInfo || !request) return
    const controller = new AbortController()
    void (async () => {
      for (const image of images) {
        if (controller.signal.aborted) return
        if (info[image.id] || !image.sourceUrl) continue
        try { const { format, bytes } = await request(image.captureIndex, 'metadata', controller.signal); remember(image.id)({ format, bytes }) } catch { /* Stays unknown. */ }
      }
    })()
    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsInfo, request, images])

  const occurrences = images.reduce((sum, image) => sum + image.occurrences.length, 0)
  const selection = images.filter(({ id }) => selected.has(id))
  const outside = selection.length ? selection.length - listed.filter(image => selected.has(image.id)).length : 0
  const detail = listed.findIndex(image => image.id === open)
  const current = detail >= 0 ? listed[detail] : undefined
  const filtered = JSON.stringify({ ...view, query: needle }) !== JSON.stringify({ visibility: 'all', alt: 'all', extra: undefined, format: 'all', size: 'all', query: '' })

  // ←/→ move in the detail, Esc closes it; not while typing in a field.
  useEffect(() => {
    if (!current) return
    const keys = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement)?.closest?.('input, select, textarea, dialog')) return
      if (event.key === 'Escape') { setOpen(undefined); event.preventDefault() }
      if (event.key === 'ArrowLeft' && detail > 0) { setOpen(listed[detail - 1].id); event.preventDefault() }
      if (event.key === 'ArrowRight' && detail < listed.length - 1) { setOpen(listed[detail + 1].id); event.preventDefault() }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [current, detail, listed])

  function renameSelected() {
    if (!prefix.trim()) return
    setNames(previous => ({ ...previous, ...Object.fromEntries(selection.map(({ id }, order) => [id, `${prefix.trim()}-${order + 1}`])) }))
    setRenaming(false)
    setMessage(`Výstupní názvy nastaveny: ${selection.length}.`)
  }

  async function process(items: WebWorkspaceImage[], operation: 'download' | 'zip' | 'import' | 'edit') {
    if (!request || currentOperation.current) return
    const controller = new AbortController()
    currentOperation.current = controller
    setBusy(true)
    setMessage('Načítání obrázků…')
    const files: { blob: File; name: string; image: WebWorkspaceImage }[] = []
    let bytes = 0

    try {
      for (const image of items) {
        if (controller.signal.aborted) return
        try {
          const result = await request(exact(image)?.index ?? image.captureIndex, 'file', controller.signal)
          if (!result.base64 || bytes + result.bytes > 128 * 1024 * 1024) continue
          const content = Uint8Array.from(atob(result.base64), (character) => character.charCodeAt(0))
          const name = exportName(image, names[image.id], result.format)
          const blob = new File([content], image.original.name || name, { type: result.format })
          bytes += blob.size
          files.push({ blob, name, image })
        } catch {
          // Continue with the remaining images.
        }
      }
      if (controller.signal.aborted) return
      if (!files.length) {
        setMessage('Žádný z vybraných obrázků se nepodařilo načíst.')
        return
      }
      const skipped = items.length - files.length
      if (operation === 'zip') await downloadZip(files, 'axo-obrazky.zip')
      if (operation === 'download') downloadImage(files[0].blob, files[0].name)
      if (operation === 'import' || operation === 'edit') {
        const imported = files.map(({ blob, name, image }) => {
          const metadata = { ...(exact(image) ?? image.original.metadata), format: blob.type, bytes: blob.size }
          return {
            ...image,
            id: crypto.randomUUID(),
            original: { ...image.original, file: blob, metadata },
            outputName: operation === 'edit' ? name : webpName(name.replace(/\.[^.]+$/, '')),
            currentMetadata: metadata,
          }
        })
        if (operation === 'edit') onEdit(imported[0])
        else onImport(imported, skipped === 0)
      }
      setMessage(skipped ? `Zpracováno: ${files.length}. Nedostupné nebo nad limitem: ${skipped}.` : '')
    } catch {
      setMessage('Export se nepodařilo vytvořit.')
    } finally {
      currentOperation.current = null
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url)
      setMessage('URL zkopírována.')
    } catch {
      setMessage('URL se nepodařilo zkopírovat.')
    }
  }

  const resetFilters = () => setView({ visibility: 'all', alt: 'all', extra: undefined, format: 'all', size: 'all', query: '' })
  const check = (id: string) => (checked: boolean) => setSelected(previous => {
    const next = new Set(previous)
    if (checked) next.add(id); else next.delete(id)
    return next
  })
  const inspector = !!host?.closest('.pi-studio [data-inspector-section]')
  const stat = (Icon: typeof Eye, label: string, count: number | string, pressed: boolean, onClick: () => void, disabled = false, reset = false) =>
    <button type="button" className="stat-filter" aria-pressed={pressed} disabled={disabled || busy} onClick={onClick} {...(reset ? { 'data-image-reset': '' } : {})}><span>{inspector && <Icon aria-hidden />}{label}</span><b>{count}</b></button>
  const set = (patch: Partial<typeof view>) => setView(v => ({ ...v, ...patch }))
  const cardProps = (image: WebWorkspaceImage): CardProps => ({ inspector, image, address: address(image), occurrence: exact(image) ?? shownOccurrence(image, view), info: info[image.id], request, onInfo: remember(image.id),
    checked: selected.has(image.id), onCheck: check(image.id), active: open === image.id, onOpen: () => setOpen(open === image.id ? undefined : image.id), busy })

  // Keep the user's filter, selection and filenames across tool switches. Only the live
  // Inspector host mounts previews and their metadata requests.
  if (!host) return null
  const summary = <details className="astra-image-details" onToggle={event => {
    const details = event.currentTarget
    const list = details.closest<HTMLElement>('[data-inspector-scroll]')
    if (!list) return
    if (details.open) {
      // The growing filter bar can no longer stick. Keep the table, not a thumbnail, in view.
      details.scrollIntoView({ block: details.offsetHeight > list.clientHeight ? 'start' : 'nearest' })
    } else {
      const offset = galleryOffset.current
      galleryOffset.current = null
      // Let the resize observer re-pin the compact toolbar before returning to the row.
      if (offset) requestAnimationFrame(() => requestAnimationFrame(() => {
        if (details.isConnected && !details.open && list.hasAttribute('data-sticky-filters')) list.scrollTop = offset
      }))
    }
  }}>
    <summary onClick={event => {
      const list = event.currentTarget.closest<HTMLElement>('[data-sticky-filters]')
      if (!event.currentTarget.closest('details[open]')) galleryOffset.current = list?.scrollTop ?? null
    }}>Výskyty <b>{occurrences}</b></summary>
    <table data-image-summary="" data-unique={images.length} data-occurrences={occurrences}>
      <caption>{host.dataset.scope === 'all' ? 'Celá stránka' : 'Obsah stránky'}</caption>
      <thead><tr><th>Zdroj</th><th>Obrázky</th><th>Výskyty</th></tr></thead>
      <tbody>
        {(['noAlt','emptyAlt','background'] as const).map(key => <tr key={key} data-kind={key}>
          <th>{key === 'noAlt' ? 'Chybí atribut ALT' : key === 'emptyAlt' ? 'Prázdný ALT' : 'Pozadí CSS'}</th>
          <td>{images.filter(byAlt(key)).length}</td>
          <td>{images.flatMap(i => i.occurrences).filter(occurrenceFilters[key]!).length}</td></tr>)}
        <tr><th>Různé URL</th><td>{images.filter(i => i.sourceUrl).length}</td><td>—</td></tr>
      </tbody>
    </table>
  </details>
  const filteredCount = filtered && <span role="status">Zobrazeno {listed.length} z {images.length}</span>
  return createPortal(
    <section className="space-y-3" aria-label="Galerie obrázků" data-image-gallery="" data-image-filter={view.extra ?? (view.alt !== 'all' ? view.alt : view.visibility)}>
      {/* #94 B2: unique images and their occurrences are named apart; the same numbers as the Inspector overview. */}
      {host.dataset.scope === 'all' && <p className="text-sm font-medium" data-image-scope="">{xray !== undefined ? 'Přechod z X-Ray' : 'Přechod z nálezu Preflightu'} · včetně globálních prvků celé stránky · globální výskyty · {images.flatMap(i => i.occurrences).filter(o => o.global).length}</p>}
      <div className="inspector-filters space-y-3">
        <div role="group" aria-label="Počty obrázků · filtr" className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
          {stat(Image, 'Unikátní obrázky', images.length, !filtered, resetFilters, false, true)}
          {stat(Eye, 'Viditelné', visibilityAvailable ? images.filter(byVisibility('visible')).length : '—', view.visibility === 'visible', () => set({ visibility: view.visibility === 'visible' ? 'all' : 'visible' }), !visibilityAvailable)}
          {stat(EyeOff, 'Skryté', visibilityAvailable ? images.filter(byVisibility('hidden')).length : '—', view.visibility === 'hidden', () => set({ visibility: view.visibility === 'hidden' ? 'all' : 'hidden' }), !visibilityAvailable)}
          {stat(CircleAlert, 'Bez ALT', images.filter(byAlt('noAlt')).length, view.alt === 'noAlt', () => set({ alt: view.alt === 'noAlt' ? 'all' : 'noAlt' }))}
          {stat(TextCursorInput, 'Prázdný ALT', images.filter(byAlt('emptyAlt')).length, view.alt === 'emptyAlt', () => set({ alt: view.alt === 'emptyAlt' ? 'all' : 'emptyAlt' }))}
          {stat(Layers, 'CSS pozadí', images.filter(byAlt('background')).length, view.alt === 'background', () => set({ alt: view.alt === 'background' ? 'all' : 'background' }))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="search-field"><Search className="size-4" aria-hidden />
            <input type="search" className="ui-field" placeholder="Název, ALT, URL…" aria-label="Hledat v obrázcích" value={view.query} onChange={e => set({ query: e.target.value })} /></label>
          <select className="ui-field ui-select" aria-label="Formát" value={view.format} disabled={busy} onChange={e => set({ format: e.target.value })}>
            <option value="all">Formát: Vše</option>{formats.map(f => <option key={f} value={f}>{f === 'unknown' ? 'Neznámý' : f}</option>)}</select>
          <select className="ui-field ui-select" aria-label="Velikost souboru" value={view.size} disabled={busy || !request} onChange={e => set({ size: e.target.value })}>
            <option value="all">Velikost: Vše</option>{Object.entries(sizes).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
          <select className="ui-field ui-select" aria-label="Viditelnost" value={view.visibility} disabled={busy || !visibilityAvailable} onChange={e => set({ visibility: e.target.value })}>
            {Object.entries(visibilities).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
          <select className="ui-field ui-select" aria-label="ALT" value={view.alt} disabled={busy} onChange={e => set({ alt: e.target.value })}>
            {Object.entries(alts).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
          {view.extra && <span className="ui-button ui-button-sm" data-image-extra="">{extras[view.extra]}
            <button type="button" aria-label={'Zrušit filtr ' + extras[view.extra]} onClick={() => set({ extra: undefined })}><X className="size-3.5" aria-hidden /></button></span>}
          {inspector && <div className="pi-image-results">
            {filteredCount}
            {summary}
          </div>}
          <span className="ms-auto flex items-center gap-2">
          {filtered && inspector && <button type="button" className="ui-button ui-button-sm" disabled={busy}
            onClick={resetFilters}>
            <X className="size-4" aria-hidden />Zrušit filtry</button>}
          {listed.length > 0 && <button type="button" className="ui-button ui-button-sm" disabled={busy}
            onClick={() => setSelected(new Set([...selected, ...listed.map(({ id }) => id)]))}><CheckSquare className="size-4" aria-hidden />{filtered ? 'Vybrat vše zobrazené' : 'Vybrat vše'}</button>}
          <span className="segmented" role="group" aria-label="Zobrazení">
            <button type="button" aria-pressed={layout === 'gallery'} onClick={() => setLayout('gallery')}><LayoutGrid className="size-4" aria-hidden />Galerie</button>
            <button type="button" aria-pressed={layout === 'list'} onClick={() => setLayout('list')}><List className="size-4" aria-hidden />Seznam</button>
          </span></span>
        </div>
        {selection.length > 0 ? <div className="selection-bar" data-image-selection="">
          <span className="text-sm font-medium">Vybráno: {selection.length} {plural(selection.length, 'obrázek', 'obrázky', 'obrázků')}{outside ? ` · ${outside} mimo filtr` : ''}</span>
          <button type="button" className="text-sm underline" disabled={busy} onClick={() => setSelected(new Set())}>Zrušit výběr</button>
          <span className="ms-auto flex flex-wrap items-center gap-2">
            {renaming ? <>
              <input className={field} aria-label="Hromadný název" placeholder="např. hbo-max" value={prefix} disabled={busy} autoFocus
                onChange={e => setPrefix(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') renameSelected(); if (e.key === 'Escape') setRenaming(false) }} />
              <button type="button" className="ui-button ui-button-sm" disabled={!prefix.trim()} onClick={renameSelected}><Check className="size-4" aria-hidden />Použít</button>
            </> : <>
              <button type="button" className="ui-button ui-button-sm ui-button-primary" disabled={busy || !request} onClick={() => void process(selection, 'zip')}><FileArchive className="size-4" aria-hidden />Stáhnout ZIP</button>
              <button type="button" className="ui-button ui-button-sm" disabled={busy || !request} onClick={() => void process(selection, 'import')}><Send className="size-4" aria-hidden />Odeslat do WebP Konvertoru</button>
              <button type="button" className="ui-button ui-button-sm" disabled={busy} onClick={() => setRenaming(true)}><Pencil className="size-4" aria-hidden />Přejmenovat</button>
            </>}
          </span>
        </div> : null}
      </div>
      {!visibilityAvailable && <p role="status" className="text-sm">Viditelnost nelze určit. Připojený Data Bridge neposlal údaje
        o viditelnosti. Aktualizujte rozšíření na 0.4.5 nebo novější.</p>}
      {!request && images.length > 0 && <p className="text-sm">Pro úplná metadata a práci se soubory použijte Data Bridge 0.4.2 nebo novější.</p>}
      {!inspector && <div className="flex flex-wrap items-center gap-3 text-sm">{summary}{filteredCount}</div>}
      {message && <p role="status" className="text-sm">{message}</p>}
      {!listed.length ? <p>{images.length ? 'Filtrům neodpovídá žádný obrázek.' : 'Na stránce nejsou žádné obrázky.'}</p>
        : <div className={current ? 'image-split' : undefined}>
          {layout === 'gallery'
            ? <div className={'image-grid' + (current ? ' image-grid-narrow' : '')}>{listed.map(image => <ImageCard key={image.id} {...cardProps(image)} />)}</div>
            : <table className="link-table" aria-label="Obrázky">
              {inspector && <thead><tr>{['', '', 'Soubor a adresa', 'Formát', 'Rozměry', 'Velikost', 'Popis'].map((col, i) =>
                <th scope="col" key={i}>{col}</th>)}</tr></thead>}
              <tbody>{listed.map(image => <ImageListRow key={image.id} {...cardProps(image)} />)}</tbody></table>}
          {current && <ImageDetail image={current} address={address(current)} occurrence={exact(current) ?? shownOccurrence(current, view)} info={info[current.id]} position={detail} total={listed.length}
            name={names[current.id] ?? current.outputName ?? ''} onRename={value => setNames({ ...names, [current.id]: value })} busy={busy} request={request}
            onClose={() => setOpen(undefined)} onMove={step => setOpen(listed[detail + step]?.id)}
            onDownload={() => void process([current], 'download')} onEdit={() => void process([current], 'edit')} onCopy={() => void copy(address(current) ?? '')} />}
        </div>}
    </section>, host
  )
}

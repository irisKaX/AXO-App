import { presentTarget } from '../../core/collector/linkContext'
import { createPortal } from 'react-dom'
import { useEffect, useId, useRef, useState } from 'react'
import { ImageLightbox } from './ImageLightbox'
import type { ImageMetadata, WebWorkspaceImage, WorkspaceImage } from '../../core/data/imageWorkspace'
import { requestWebImage } from '../../core/bridge/webImageTransfer'
import { downloadImage, downloadZip, safeFilename, webpName } from '../../core/services/webp'

const action = 'ui-button'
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

function LoadingHint({ loading }: Pick<ImageMetadata, 'loading'>) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  if (loading !== 'lazy' && loading !== 'eager') return <>Neznámé</>
  return (
    <span className="relative inline-block cursor-help underline decoration-dotted underline-offset-4"
      tabIndex={0} aria-describedby={id} onFocus={() => setVisible(true)} onBlur={() => setVisible(false)}
      onMouseEnter={() => setVisible(true)} onMouseLeave={() => setVisible(false)}
      onKeyDown={event => { if (event.key === 'Escape') setVisible(false) }}>
      {loading === 'lazy' ? 'Lazy' : 'Eager'}
      <span id={id} role="tooltip" hidden={!visible}
        className="absolute bottom-full left-0 z-10 w-40 rounded bg-primary p-2 text-xs break-normal text-primary-foreground">
        {loading === 'lazy' ? 'Prohlížeč může načtení odložit, než se k obrázku přiblížíte.'
          : 'Načíst i mimo viditelnou část stránky.'}
      </span>
    </span>
  )
}

function WebImageRow({ image, xray, filter, checked, onCheck, name, onRename, request, onDownload, onEdit, onCopy, busy }: {
  image: WebWorkspaceImage
  xray?: string
  filter: Filter
  checked: boolean
  onCheck: (value: boolean) => void
  name: string
  onRename: (value: string) => void
  request?: Request
  onDownload: () => void
  onEdit: () => void
  onCopy: (value: string) => void
  busy: boolean
}) {
  const [fileInfo, setFileInfo] = useState<Pick<ImageMetadata, 'format' | 'bytes'>>({})
  const [previewDimensions, setPreviewDimensions] = useState<{ width: number; height: number }>()
  const [previewFailed, setPreviewFailed] = useState(false)
  const row = useRef<HTMLElement>(null)

  useEffect(() => {
    const element = row.current
    if (!element || !request || !image.sourceUrl) return
    const controller = new AbortController()
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      void request(image.captureIndex, 'metadata', controller.signal).then(
        ({ format, bytes }) => setFileInfo({ format, bytes }),
        () => {},
      )
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
      controller.abort()
    }
  }, [image.captureIndex, image.sourceUrl, request])

  const test = occurrenceFilters[filter]
  const occurrence = image.occurrences.find(o => String(o.index) === xray) ?? (test ? image.occurrences.find(test) : filter === 'all' || filter === 'noSource' ? undefined : image.occurrences.find(({ visible }) => visible === (filter === 'visible')))
    ?? image.occurrences.find(({ visible }) => visible) ?? image.occurrences[0]
  const { alt, width, height, renderedWidth, renderedHeight, loading, visible, kind } = occurrence
  const inline = image.sourceUrl?.startsWith('data:')
  const address = image.sourceUrl && xray !== undefined ? presentTarget(image.sourceUrl, document.baseURI) : image.sourceUrl
  return (
    <article ref={row} data-item={image.occurrences.length === 1 ? 'image:' + image.captureIndex : undefined} className="grid gap-3 rounded border border-border p-2 sm:grid-cols-[7rem_minmax(0,1fr)]">
      {image.sourceUrl && !previewFailed
        ? <ImageLightbox src={image.sourceUrl} label={alt || image.original.name || 'Obrázek z webu'}>
          <img src={image.sourceUrl} alt={alt ?? ''} loading="lazy" referrerPolicy="no-referrer"
            onError={() => setPreviewFailed(true)} onLoad={({ currentTarget }) =>
              setPreviewDimensions({ width: currentTarget.naturalWidth, height: currentTarget.naturalHeight })}
            className="h-20 w-full rounded bg-muted object-contain" />
        </ImageLightbox>
        : <p className="grid h-20 place-items-center rounded bg-muted p-2 text-sm">Náhled není dostupný</p>}
      <div className="min-w-0 space-y-2">
        <label className="flex items-start gap-2 break-all font-semibold">
          <input type="checkbox" className="mt-1 shrink-0" checked={checked} disabled={busy}
            onChange={(event) => onCheck(event.target.checked)} />
          {image.original.name ?? 'Neznámý původní název'}
        </label>
        {/* #94 I7: the facts most used for review in one compact grid; the rest one click away. */}
        <dl className="grid gap-x-4 gap-y-0.5 break-all text-sm sm:grid-cols-[auto_minmax(0,1fr)_auto_minmax(0,1fr)]">
          {kind === 'background' && <><dt>Typ</dt><dd>Pozadí CSS</dd></>}
          {occurrence.global && <><dt>Umístění</dt><dd>Globální prvek</dd></>}
          <dt>ALT</dt><dd>{kind === 'background' ? 'Nepoužívá se' : altLabel(alt)}</dd>
          <dt>Viditelnost</dt><dd>{visibility(visible)}</dd>
          <dt>Formát</dt><dd>{fileInfo.format ?? 'Neznámý'}</dd>
          <dt>Velikost souboru</dt><dd>{fileInfo.bytes === undefined ? 'Neznámá' : `${fileInfo.bytes.toLocaleString('cs-CZ')} B`}</dd>
          <dt>Originální rozměry</dt><dd>{dimensions(width ?? previewDimensions?.width, height ?? previewDimensions?.height)}</dd>
          <dt>Vykreslené rozměry</dt><dd>{dimensions(renderedWidth, renderedHeight)}</dd>
        </dl>
        <p className="break-all text-xs text-muted-foreground">{inline ? 'Vložený obrázek (data:)' : address ?? 'Zdrojová URL nedostupná'}</p>
        <details className="text-sm">
          <summary className="w-fit cursor-pointer">Další údaje a výstupní název</summary>
          <dl className="mt-1 grid gap-x-4 gap-y-1 break-all sm:grid-cols-[auto_minmax(0,1fr)]">
            <dt>Načítání</dt><dd><LoadingHint loading={loading} /></dd>
            <dt>Zdrojová URL</dt><dd>{inline ? 'Vložený obrázek (data:)' : address ?? 'Nedostupná'}</dd>
          </dl>
        {image.occurrences.length > 1 && (
          <details className="mt-1 text-sm">
            <summary className="cursor-pointer">Výskyty ({image.occurrences.length})</summary>
            <ul className="mt-1 space-y-1">
              {image.occurrences.map((entry, order) => (
                <li key={order} data-item={'image:' + entry.index}>{entry.number ?? order + 1}. {visibility(entry.visible)} · {entry.kind === 'background' ? 'Pozadí CSS' : `ALT: ${altLabel(entry.alt)}`} · {dimensions(entry.renderedWidth, entry.renderedHeight)}</li>
              ))}
            </ul>
          </details>
        )}
        <label className="mt-1 flex flex-wrap items-center gap-2 text-sm">
          Výstupní název
          <input className={field} value={name} disabled={busy} onChange={(event) => onRename(event.target.value)} />
        </label>
        </details>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={action + ' ui-button-sm'} disabled={busy || !request || !image.sourceUrl} onClick={onDownload}>Stáhnout</button>
          <button type="button" className={action + ' ui-button-sm'} disabled={busy || !request || !image.sourceUrl} onClick={onEdit}>Upravit obrázek</button>
          {image.sourceUrl && <>
            <button type="button" className={action + ' ui-button-sm'} disabled={!address} onClick={() => address && onCopy(address)}>Kopírovat URL</button>
            {!inline && <a className={action + ' ui-button-sm'} href={image.sourceUrl} target="_blank" rel="noopener noreferrer">Otevřít originál</a>}
          </>}
        </div>
      </div>
    </article>
  )
}

export function Images({ host, images, visibilityAvailable, request, onImport, onEdit }: {
  host: HTMLDivElement | null
  images: WebWorkspaceImage[]
  visibilityAvailable: boolean
  request?: Request
  onImport: (images: WorkspaceImage[], activate: boolean) => void
  onEdit: (image: WorkspaceImage) => void
}) {
  const [filter, setFilter] = useState<Filter>('visible')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [names, setNames] = useState<Record<string, string>>({})
  const [prefix, setPrefix] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const currentOperation = useRef<AbortController | null>(null)
  useEffect(() => () => currentOperation.current?.abort(), [])

  const matching = (key: Filter) => {
    if (key === 'noSource') return images.filter(({ sourceUrl }) => !sourceUrl)
    const test = occurrenceFilters[key]
    if (test) return images.filter(({ occurrences }) => occurrences.some(test))
    return key === 'all' ? images : !visibilityAvailable ? [] : images.filter(({ occurrences }) =>
      occurrences.some(({ visible }) => visible === (key === 'visible')))
  }
  const listed = matching(filter)
  const occurrences = images.reduce((sum, image) => sum + image.occurrences.length, 0)
  // #94 review B2: unique images and their occurrences are named apart; Preflight counts occurrences.
  const both = (key: Filter) => matching(key).length + ' (výskyty · ' + images.flatMap(i => i.occurrences).filter(occurrenceFilters[key]!).length + ')'
  // #94 P3: a Preflight finding opens the Inspector with the filter of its images.
  useEffect(() => {
    const requested = host?.dataset.filter
    if (requested && requested in filters) { setFilter(requested as Filter); setSelected(new Set()) }
  }, [host])
  const selection = listed.filter(({ id }) => selected.has(id))

  function renameSelected() {
    if (!prefix.trim()) return
    setNames((previous) => ({
      ...previous,
      ...Object.fromEntries(selection.map(({ id }, order) => [id, `${prefix.trim()}-${order + 1}`])),
    }))
  }

  async function process(items: WebWorkspaceImage[], operation: 'download' | 'zip' | 'import' | 'edit') {
    if (!request || currentOperation.current) return
    const controller = new AbortController()
    currentOperation.current = controller
    setBusy(true)
    setMessage('Načítání obrázků…')
    const files: { blob: File; name: string; image: WorkspaceImage }[] = []
    let bytes = 0

    try {
      for (const image of items) {
        if (controller.signal.aborted) return
        try {
          const result = await request(image.captureIndex, 'file', controller.signal)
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
          const metadata = { ...image.original.metadata, format: blob.type, bytes: blob.size }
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

  // Keep the user's filter, selection and filenames across tool switches. Only the live
  // Inspector host mounts previews and their metadata requests.
  if (!host) return null
  return createPortal(
    <section className="space-y-3">
      <h2 className="font-semibold">Obrázky{(visibilityAvailable || filter === 'all' || filter in occurrenceFilters) && ` (${listed.length})`}</h2>
      {/* #94 B2: every number says what it counts; the same numbers as the Inspector overview. */}
      {host.dataset.scope === 'all' && <p className="text-sm font-medium" data-image-scope="">Přechod z nálezu Preflightu · včetně globálních prvků celé stránky · globální výskyty · {images.flatMap(i => i.occurrences).filter(o => o.global).length}</p>}
      <p className="text-sm" data-image-summary="">Unikátní obrázky v {host.dataset.scope === 'all' ? 'celé stránce' : 'obsahu stránky'} · {images.length} · výskyty · {occurrences}
        {visibilityAvailable && ' · viditelné · ' + matching('visible').length + ' · skryté · ' + matching('hidden').length}
        {' · unikátní bez ALT · '}{both('noAlt')}{' · s prázdným ALT · '}{both('emptyAlt')}{' · pozadí CSS · '}{both('background')}</p>
      <div className="inspector-filters space-y-2">
      <label className="flex items-center gap-2 text-sm">
        Zobrazit
        <select className={field} disabled={busy} value={filter} onChange={(event) => {
          setFilter(event.target.value as Filter)
          setSelected(new Set())
        }}>
          {Object.entries(filters).map(([value, label]) => <option key={value} value={value} disabled={!visibilityAvailable && (value === 'visible' || value === 'hidden')}>{label}</option>)}
        </select>
      </label>
      {!visibilityAvailable && (
        <p role="status" className="text-sm">Viditelnost nelze určit. Připojený Data Bridge neposlal údaje
          o viditelnosti. Aktualizujte rozšíření na 0.4.5 nebo novější. Ve filtru Všechny obrázky
          zůstávají dostupné záznamy bez ověřené viditelnosti.</p>
      )}
      {!request && images.length > 0 && <p className="text-sm">Pro úplná metadata a práci se soubory použijte Data Bridge 0.4.2 nebo novější.</p>}
      {listed.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={action} disabled={busy}
            onClick={() => setSelected(selection.length === listed.length ? new Set() : new Set(listed.map(({ id }) => id)))}>
            {selection.length === listed.length ? 'Zrušit výběr' : 'Vybrat vše'}
          </button>
          <button type="button" className={action} disabled={busy || !request || selection.length === 0}
            onClick={() => void process(selection, 'zip')}>Stáhnout ZIP</button>
          <button type="button" className={action} disabled={busy || !request || selection.length === 0}
            onClick={() => void process(selection, 'import')}>Odeslat do konvertoru</button>
          <label className="flex flex-wrap items-center gap-2 text-sm">
            Hromadný název
            <input className={field} value={prefix} disabled={busy} onChange={(event) => setPrefix(event.target.value)} />
          </label>
          <button type="button" className={action} disabled={busy || !prefix.trim() || selection.length === 0}
            onClick={renameSelected}>Přejmenovat vybrané</button>
        </div>
      )}
      </div>
      {message && <p role="status" className="text-sm">{message}</p>}
      {listed.map((image) => (
        <WebImageRow key={image.id} image={image} xray={host.dataset.xray} filter={filter} checked={selected.has(image.id)} busy={busy}
          request={request} name={names[image.id] ?? image.outputName ?? ''} onRename={(name) => setNames({ ...names, [image.id]: name })}
          onCheck={(checked) => setSelected((previous) => {
            const next = new Set(previous)
            if (checked) next.add(image.id)
            else next.delete(image.id)
            return next
          })}
          onDownload={() => void process([image], 'download')} onEdit={() => void process([image], 'edit')} onCopy={copy} />
      ))}
    </section>, host
  )
}

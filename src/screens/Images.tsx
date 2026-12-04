import { useEffect, useRef, useState } from 'react'
import type { ImageMetadata, WorkspaceImage } from '../lib/imageWorkspace'
import { requestWebImage } from '../lib/webImageTransfer'
import { downloadImage, downloadZip, safeFilename, webpName } from '../lib/webp'

const action = 'rounded border border-neutral-300 px-3 py-2 text-sm hover:bg-neutral-100 disabled:opacity-40'
const field = 'min-w-0 rounded border border-neutral-300 bg-white px-2 py-1 text-sm'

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

function WebImageRow({ image, index, checked, onCheck, name, onRename, request, onDownload, onEdit, onCopy, busy }: {
  image: WorkspaceImage
  index: number
  checked: boolean
  onCheck: (value: boolean) => void
  name: string
  onRename: (value: string) => void
  request?: Request
  onDownload: () => void
  onEdit: () => void
  onCopy: () => void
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
      void request(index, 'metadata', controller.signal).then(
        ({ format, bytes }) => setFileInfo({ format, bytes }),
        () => {},
      )
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
      controller.abort()
    }
  }, [index, image.sourceUrl, request])

  const { alt, width, height, renderedWidth, renderedHeight, loading } = image.original.metadata
  return (
    <article ref={row} className="grid gap-3 rounded border border-neutral-200 p-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
      {image.sourceUrl && !previewFailed
        ? <img src={image.sourceUrl} alt={alt ?? ''} loading="lazy" referrerPolicy="no-referrer"
          onError={() => setPreviewFailed(true)} onLoad={({ currentTarget }) =>
            setPreviewDimensions({ width: currentTarget.naturalWidth, height: currentTarget.naturalHeight })}
          className="h-28 w-full rounded bg-neutral-100 object-contain" />
        : <p className="grid h-28 place-items-center rounded bg-neutral-100 p-2 text-sm">Náhled není dostupný</p>}
      <div className="min-w-0 space-y-3">
        <label className="flex items-start gap-2 break-all font-semibold">
          <input type="checkbox" className="mt-1 shrink-0" checked={checked} disabled={busy}
            onChange={(event) => onCheck(event.target.checked)} />
          {image.original.name ?? 'Neznámý původní název'}
        </label>
        <dl className="grid gap-x-4 gap-y-1 break-all text-sm sm:grid-cols-[auto_minmax(0,1fr)]">
          <dt>ALT</dt><dd>{alt === null ? 'Chybí' : alt || 'Prázdný'}</dd>
          <dt>Formát</dt><dd>{fileInfo.format ?? 'Neznámý'}</dd>
          <dt>Velikost souboru</dt><dd>{fileInfo.bytes === undefined ? 'Neznámá' : `${fileInfo.bytes.toLocaleString('cs-CZ')} B`}</dd>
          <dt>Originální rozměry</dt><dd>{dimensions(width ?? previewDimensions?.width, height ?? previewDimensions?.height)}</dd>
          <dt>Vykreslené rozměry</dt><dd>{dimensions(renderedWidth, renderedHeight)}</dd>
          <dt>Načítání</dt><dd>{loading === 'lazy' ? 'Lazy' : loading === 'eager' ? 'Eager' : 'Neznámé'}</dd>
          <dt>Zdrojová URL</dt><dd>{image.sourceUrl ?? 'Nedostupná'}</dd>
        </dl>
        <label className="flex flex-wrap items-center gap-2 text-sm">
          Výstupní název
          <input className={field} value={name} disabled={busy} onChange={(event) => onRename(event.target.value)} />
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={action} disabled={busy || !request || !image.sourceUrl} onClick={onDownload}>Stáhnout</button>
          <button type="button" className={action} disabled={busy || !request || !image.sourceUrl} onClick={onEdit}>Upravit obrázek</button>
          {image.sourceUrl && <>
            <button type="button" className={action} onClick={onCopy}>Kopírovat URL</button>
            <a className={action} href={image.sourceUrl} target="_blank" rel="noopener noreferrer">Otevřít originál</a>
          </>}
        </div>
      </div>
    </article>
  )
}

export function Images({ images, request, onImport, onEdit }: {
  images: WorkspaceImage[]
  request?: Request
  onImport: (images: WorkspaceImage[], activate: boolean) => void
  onEdit: (image: WorkspaceImage) => void
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [names, setNames] = useState<Record<string, string>>({})
  const [prefix, setPrefix] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const currentOperation = useRef<AbortController | null>(null)
  useEffect(() => () => currentOperation.current?.abort(), [])

  const selection = images.flatMap((image, index) => selected.has(image.id) ? [index] : [])

  function renameSelected() {
    if (!prefix.trim()) return
    setNames((previous) => ({
      ...previous,
      ...Object.fromEntries(selection.map((index, order) => [images[index].id, `${prefix.trim()}-${order + 1}`])),
    }))
  }

  async function process(indices: number[], operation: 'download' | 'zip' | 'import' | 'edit') {
    if (!request || currentOperation.current) return
    const controller = new AbortController()
    currentOperation.current = controller
    setBusy(true)
    setMessage('Načítání obrázků…')
    const files: { blob: File; name: string; image: WorkspaceImage }[] = []
    let bytes = 0

    try {
      for (const index of indices) {
        if (controller.signal.aborted) return
        try {
          const image = images[index]
          const result = await request(index, 'file', controller.signal)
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
      const skipped = indices.length - files.length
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

  return (
    <section className="space-y-3">
      <h2 className="font-semibold">Obrázky ({images.length})</h2>
      {!request && images.length > 0 && <p className="text-sm">Pro úplná metadata a práci se soubory použijte Data Bridge 0.4.2 nebo novější.</p>}
      {images.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={action} disabled={busy}
            onClick={() => setSelected(selection.length === images.length ? new Set() : new Set(images.map(({ id }) => id)))}>
            {selection.length === images.length ? 'Zrušit výběr' : 'Vybrat vše'}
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
      {message && <p role="status" className="text-sm">{message}</p>}
      {images.map((image, index) => (
        <WebImageRow key={image.id} image={image} index={index} checked={selected.has(image.id)} busy={busy}
          request={request} name={names[image.id] ?? image.outputName ?? ''} onRename={(name) => setNames({ ...names, [image.id]: name })}
          onCheck={(checked) => setSelected((previous) => {
            const next = new Set(previous)
            if (checked) next.add(image.id)
            else next.delete(image.id)
            return next
          })}
          onDownload={() => void process([index], 'download')} onEdit={() => void process([index], 'edit')} onCopy={() => void copy(image.sourceUrl ?? '')} />
      ))}
    </section>
  )
}

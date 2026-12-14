import { useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { ImagePreview } from './ImagePreview'
import type { WorkspaceImage } from '../../core/data/imageWorkspace'
import { convertWebp, downloadImage, downloadWebpZip, inspectImage, webpName } from '../../core/services/webp'

const action = 'rounded border border-neutral-300 px-3 py-2 text-sm hover:bg-neutral-100 disabled:opacity-40'
const primary = 'rounded bg-neutral-900 px-3 py-2 text-sm text-white hover:bg-neutral-700 disabled:opacity-40'
const field = 'rounded border border-neutral-300 bg-white px-2 py-1'
const initialResize = { width: 1920, height: 1080, keepRatio: true, noUpscale: true }

function describe(metadata: WorkspaceImage['currentMetadata']) {
  const dimensions = metadata.width && metadata.height ? `${metadata.width} × ${metadata.height} px` : 'Neznámé rozměry'
  const size = metadata.bytes === undefined ? 'Neznámá velikost' : `${metadata.bytes.toLocaleString('cs-CZ')} B`
  return `${metadata.format || 'Neznámý formát'} · ${dimensions} · ${size}`
}

function ImageRow({ image, busy, canConvert, onConvert, onRemove, onRename, onEdit }: {
  image: WorkspaceImage
  busy: boolean
  canConvert: boolean
  onConvert: () => void
  onEdit: () => void
  onRemove: () => void
  onRename: (name: string) => void
}) {
  const [compare, setCompare] = useState(false)
  const { original, output, currentMetadata, outputName, status } = image
  const input = image.input ?? original
  const inputLabel = image.input ? 'Vstup' : 'Originál'
  const difference = input.metadata.bytes && currentMetadata.bytes !== undefined
    ? (1 - currentMetadata.bytes / input.metadata.bytes) * 100 : undefined

  return (
    <article className="space-y-3 rounded border border-neutral-200 p-3">
      <h3 className="break-all font-semibold">{original.name}</h3>
      <div className={output && compare ? 'grid grid-cols-2 gap-3' : ''}>
        {input.file && (!output || compare) && (
          <figure className="space-y-1">
            <ImagePreview file={input.file} label={`${inputLabel}: ${original.name}`} />
            <figcaption className="text-sm">{inputLabel} · {describe(input.metadata)}</figcaption>
          </figure>
        )}
        {output && (
          <figure className="space-y-1">
            <ImagePreview file={output} label={`Výsledek: ${original.name}`} />
            <figcaption className="text-sm">Výsledek · {describe(currentMetadata)}</figcaption>
          </figure>
        )}
      </div>
      {output && !compare && <p className="text-sm">{inputLabel} · {describe(input.metadata)}</p>}
      {output && difference !== undefined && (
        <p className="text-sm">{difference >= 0 ? 'Úspora' : 'Nárůst velikosti'} {Math.abs(difference).toLocaleString('cs-CZ', { maximumFractionDigits: 1 })} %</p>
      )}
      <p className="text-sm" role={status === 'error' ? 'alert' : 'status'}>
        {{ ready: 'Připraveno', processing: 'Probíhá zpracování…', complete: 'Převedeno', error: 'Soubor se nepodařilo zpracovat.' }[status]}
      </p>
      {output && (
        <label className="flex flex-wrap items-center gap-2 text-sm">
          Výstupní název
          <input className={field} value={outputName ?? ''} disabled={busy} onChange={(event) => onRename(event.target.value)} />
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={action} disabled={busy || !canConvert} onClick={onConvert}>{output ? 'Převést znovu' : 'Převést'}</button>
        {output && <>
          <button type="button" className={action} aria-pressed={compare} onClick={() => setCompare(!compare)}>Porovnat</button>
          <button type="button" className={action} onClick={() => downloadImage(output, webpName(outputName))}>Stáhnout WebP</button>
          <button type="button" className={action} onClick={onEdit}>Upravit výsledek</button>
        </>}
        <button type="button" className={action} disabled={busy} onClick={onRemove}>Odebrat</button>
      </div>
    </article>
  )
}

export function Converter({ images, setImages, onEdit }: {
  images: WorkspaceImage[]
  setImages: Dispatch<SetStateAction<WorkspaceImage[]>>
  onEdit: (image: WorkspaceImage) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const operation = useRef(false)
  const [quality, setQuality] = useState(85)
  const [lossless, setLossless] = useState(false)
  const [transparent, setTransparent] = useState(true)
  const [background, setBackground] = useState('#ffffff')
  const [resizeEnabled, setResizeEnabled] = useState(false)
  const [resize, setResize] = useState(initialResize)
  const [busy, setBusy] = useState(false)
  const [zipError, setZipError] = useState(false)
  const validSize = !resizeEnabled || [resize.width, resize.height].every((value) => Number.isInteger(value) && value > 0)

  function update(id: string, patch: Partial<WorkspaceImage>) {
    setImages((current) => current.map((image) => image.id === id ? { ...image, ...patch } : image))
  }

  async function process(task: () => Promise<void>) {
    if (operation.current) return
    operation.current = true
    setBusy(true)
    try {
      await task()
    } finally {
      operation.current = false
      setBusy(false)
    }
  }

  function add(files: FileList) {
    const added = Array.from(files, (file): WorkspaceImage & { original: { file: File } } => ({
      id: crypto.randomUUID(),
      source: 'local',
      original: { name: file.name, file, metadata: { bytes: file.size, format: file.type || undefined } },
      outputName: webpName(file.name.replace(/\.[^.]+$/, '')),
      currentMetadata: {},
      status: 'processing',
    }))
    if (added.length === 0) return
    void process(async () => {
      setImages((current) => [...current, ...added])
      for (const image of added) {
        try {
          const dimensions = await inspectImage(image.original.file)
          const metadata = { ...image.original.metadata, ...dimensions }
          update(image.id, { original: { ...image.original, metadata }, currentMetadata: metadata, status: 'ready' })
        } catch {
          update(image.id, { status: 'error' })
        }
      }
    })
  }

  function convert(items: WorkspaceImage[]) {
    if (!validSize) return
    void process(async () => {
      for (const image of items) {
        const file = image.input?.file ?? image.original.file
        if (!file) continue
        update(image.id, { status: 'processing' })
        try {
          const result = await convertWebp(file, lossless ? 'lossless' : quality, resizeEnabled ? resize : undefined,
            transparent ? undefined : background)
          update(image.id, { ...result, status: 'complete' })
        } catch {
          update(image.id, { status: 'error' })
        }
      }
    })
  }

  function saveZip() {
    setZipError(false)
    void process(async () => {
      try {
        await downloadWebpZip(images)
      } catch {
        setZipError(true)
      }
    })
  }

  return (
    <div className="grid items-start gap-4 md:grid-cols-[minmax(230px,18rem)_minmax(0,1fr)]">
      <div className="widget space-y-4">
        <h2 className="font-semibold">Nastavení převodu do WebP</h2>
        <label className="flex gap-2 text-sm">
          <input type="checkbox" checked={lossless} disabled={busy} onChange={event => setLossless(event.target.checked)} />
          Bezztrátová komprese
        </label>
        {lossless ? <p className="text-sm">Bez další ztráty po změně rozměrů a pozadí. Soubor může být větší.</p> :
        <label className="grid gap-1 text-sm">
          Kvalita · {quality} %
          <input type="range" min="1" max="100" value={quality} disabled={busy}
            onChange={(event) => setQuality(event.target.valueAsNumber)} />
        </label>}
        <label className="flex gap-2 text-sm">
          <input type="checkbox" checked={transparent} disabled={busy} onChange={event => setTransparent(event.target.checked)} />
          Zachovat průhlednost
        </label>
        {!transparent && <label className="flex items-center gap-2 text-sm">
          Pozadí <input type="color" value={background} disabled={busy} onChange={event => setBackground(event.target.value)} />
          {background}
        </label>}
        <label className="flex gap-2 text-sm">
          <input type="checkbox" checked={resizeEnabled} disabled={busy}
            onChange={(event) => setResizeEnabled(event.target.checked)} />
          Změnit rozměry
        </label>
        {resizeEnabled && (
          <fieldset disabled={busy} className="space-y-2 text-sm">
            <button type="button" className={action}
              onClick={() => setResize({ ...resize, width: 1920, height: 1080 })}>1920 × 1080 px</button>
            <div className="grid grid-cols-2 gap-2">
              <label className="grid min-w-0 gap-1">Šířka (px)
                <input type="number" min="1" step="1" className={field} value={resize.width || ''}
                  onChange={(event) => setResize({ ...resize, width: event.target.valueAsNumber })} />
              </label>
              <label className="grid min-w-0 gap-1">Výška (px)
                <input type="number" min="1" step="1" className={field} value={resize.height || ''}
                  onChange={(event) => setResize({ ...resize, height: event.target.valueAsNumber })} />
              </label>
            </div>
            <label className="flex gap-2">
              <input type="checkbox" checked={resize.keepRatio} onChange={(event) => setResize({ ...resize, keepRatio: event.target.checked })} />
              Zachovat poměr stran
            </label>
            <label className="flex gap-2">
              <input type="checkbox" checked={resize.noUpscale} onChange={(event) => setResize({ ...resize, noUpscale: event.target.checked })} />
              Nezvětšovat menší obrázky
            </label>
            {!validSize && <p role="alert">Zadejte kladnou celočíselnou šířku i výšku.</p>}
          </fieldset>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={primary} disabled={busy || !validSize || !images.length}
            onClick={() => convert(images)}>Převést vše</button>
          <button type="button" className={action} disabled={busy || !images.some((image) => image.output)}
            onClick={saveZip}>Stáhnout ZIP</button>
        </div>
        {zipError && <p role="alert" className="text-sm">ZIP se nepodařilo vytvořit.</p>}
      </div>
      <div className="widget min-w-0 space-y-3">
        <div className={`space-y-3 rounded border border-dashed border-neutral-400 p-4 text-center ${images.length ? '' : 'py-12'}`}
          onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = busy ? 'none' : 'copy' }}
          onDrop={(event) => { event.preventDefault(); add(event.dataTransfer.files) }}>
          <p>Přetáhněte sem obrázky</p>
          <input type="file" accept="image/*" multiple hidden ref={inputRef}
            onChange={(event) => {
              if (event.currentTarget.files) add(event.currentTarget.files)
              event.currentTarget.value = ''
            }} />
          <button type="button" className={action} disabled={busy} onClick={() => inputRef.current?.click()}>
            {images.length ? 'Přidat soubory' : 'Vybrat soubory'}
          </button>
        </div>
        {images.length > 0 && (
          <button type="button" className={action} disabled={busy} onClick={() => setImages([])}>Odebrat vše</button>
        )}
        {images.map((image) => (
          <ImageRow key={image.id} image={image} busy={busy} canConvert={validSize} onEdit={() => onEdit(image)} onConvert={() => convert([image])}
            onRemove={() => setImages((current) => current.filter(({ id }) => id !== image.id))}
            onRename={(outputName) => update(image.id, { outputName })} />
        ))}
      </div>
    </div>
  )
}

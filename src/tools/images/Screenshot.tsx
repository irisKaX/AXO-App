import type { BridgePort } from '../../core/bridge/bridge'
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { ImagePreview } from './ImagePreview'
import type { WorkspaceImage } from '../../core/data/imageWorkspace'
import { takeScreenshot, type ScreenshotMode } from '../../core/bridge/screenshot'
import { downloadImage, safeFilename, webpName } from '../../core/services/webp'

const action = 'rounded border border-neutral-300 px-3 py-2 text-sm hover:bg-neutral-100 disabled:opacity-40'
const field = 'rounded border border-neutral-300 bg-white px-2 py-1 text-sm'

function pngName(name?: string) {
  return `${safeFilename(name?.replace(/\.png$/i, '') ?? '')}.png`
}

export function Screenshot({ port, selected, sourceUrl, images, setImages, onImport, onEdit }: {
  port?: BridgePort
  selected: boolean
  sourceUrl?: string
  images: WorkspaceImage[]
  setImages: Dispatch<SetStateAction<WorkspaceImage[]>>
  onImport: (image: WorkspaceImage) => void
  onEdit: (image: WorkspaceImage) => void
}) {
  const [mode, setMode] = useState<ScreenshotMode>('viewport')
  const [selector, setSelector] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const operation = useRef<AbortController | null>(null)
  useEffect(() => () => operation.current?.abort(), [])

  async function capture() {
    if (!selected || !port || operation.current) return
    const controller = new AbortController()
    operation.current = controller
    setBusy(true)
    setError('')
    setMessage('Otevírání vybrané karty…')
    try {
      const { file, width, height } = await takeScreenshot(port, mode, mode === 'element' ? selector.trim() : '',
        controller.signal, setMessage)
      const name = `screenshot-${new Date().toISOString().replace(/[:.]/g, '-')}.png`
      const original = new File([file], name, { type: 'image/png' })
      const metadata = { width, height, bytes: file.size, format: file.type }
      setImages((current) => [{
        id: crypto.randomUUID(),
        source: 'screenshot',
        sourceUrl,
        original: { name, file: original, metadata },
        outputName: name,
        currentMetadata: metadata,
        status: 'ready',
      }, ...current])
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Snímek se nepodařilo pořídit.')
    } finally {
      operation.current = null
      setMessage('')
      setBusy(false)
    }
  }

  async function copy(file: File) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': file })])
      setMessage('Snímek zkopírován.')
    } catch {
      setError('Snímek se nepodařilo zkopírovat.')
    }
  }

  return (
    <div className="space-y-4">
      <div className="widget space-y-3">
        <label className="flex flex-wrap items-center gap-2 text-sm">
          Režim snímku
          <select className={field} value={mode} disabled={busy}
            onChange={(event) => setMode(event.target.value as ScreenshotMode)}>
            <option value="full">Full Page</option>
            <option value="viewport">Viewport</option>
            <option value="element">Element</option>
            <option value="area">Area</option>
          </select>
        </label>
        {mode === 'element' && (
          <label className="grid gap-1 text-sm">
            CSS selektor (volitelný)
            <input className={field} value={selector} disabled={busy} placeholder="Např. main"
              onChange={(event) => setSelector(event.target.value)} />
            <span>Bez selektoru vyberete prvek kliknutím na stránce.</span>
          </label>
        )}
        {!selected && <p className="text-sm">Nejprve vyberte URL v horní liště.</p>}
        {selected && !port && <p className="text-sm">Pro snímání připojte Data Bridge 0.4.3 nebo novější.</p>}
        {selected && port && (
          <p className="text-sm">AXO přepne na vybranou kartu. Pokud Chrome vyžaduje potvrzení, AXO o něj požádá přímo na kartě:
            klikněte na ikonu AXO v liště prohlížeče nebo použijte zkratku rozšíření AXO (výchozí Alt + Shift + S, na Macu ⌥ Option + Shift + S).</p>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="rounded bg-neutral-900 px-3 py-2 text-sm text-white disabled:opacity-40"
            disabled={busy || !selected || !port} onClick={() => void capture()}>Pořídit snímek</button>
          {busy && <button type="button" className={action} onClick={() => operation.current?.abort()}>Zrušit snímání</button>}
        </div>
        {message && <p role="status" className="text-sm">{message}</p>}
        {error && <p role="alert" className="text-sm">{error}</p>}
      </div>
      {images.map((image) => {
        const { file, metadata } = image.original
        return file && (
          <article key={image.id} className="widget min-w-0 space-y-3">
            <ImagePreview file={file} label={image.outputName ?? 'Screenshot'} />
            <p className="text-sm">{metadata.width} × {metadata.height} px · {file.size.toLocaleString('cs-CZ')} B · PNG</p>
            <label className="flex flex-wrap items-center gap-2 text-sm">
              Název snímku
              <input className={field} value={image.outputName ?? ''} onChange={(event) => {
                const outputName = event.target.value
                setImages((current) => current.map((item) => item.id === image.id ? { ...item, outputName } : item))
              }} />
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={action} onClick={() => downloadImage(file, pngName(image.outputName))}>Stáhnout PNG</button>
              <button type="button" className={action} onClick={() => { setError(''); setMessage(''); void copy(file) }}>Kopírovat snímek</button>
              <button type="button" className={action} onClick={() => onImport({
                ...image,
                id: crypto.randomUUID(),
                outputName: webpName(pngName(image.outputName).slice(0, -4)),
              })}>Odeslat snímek do konvertoru</button>
              <button type="button" className={action} onClick={() => onEdit(image)}>Upravit snímek</button>
              <button type="button" className={action} onClick={() => setImages((current) =>
                current.filter(({ id }) => id !== image.id))}>Odebrat snímek</button>
            </div>
          </article>
        )
      })}
    </div>
  )
}

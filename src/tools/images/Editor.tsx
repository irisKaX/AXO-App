import { useImperativeHandle } from 'react'
import type { DashboardTools } from '../../app/dashboardTools'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Screen } from '../../components/shell/Screen'
import { paintEdits, selection, type ImageEdit, type Point } from './imageEdits'
import type { WorkspaceImage } from '../../core/data/imageWorkspace'
import { decodeImage, downloadImage, safeFilename, webpName } from '../../core/services/webp'

const action = 'ui-button'
const field = 'ui-field'
const tools = {
  crop: 'Ořez', rotate: 'Otočení', flip: 'Převrácení', border: 'Okraje',
  blur: 'Rozmazání', highlight: 'Zvýraznění', text: 'Text', arrow: 'Šipka',
  rectangle: 'Obdélník', ellipse: 'Elipsa',
} as const
type Tool = keyof typeof tools
type History = { edits: ImageEdit[]; cursor: number }
const emptyHistory: History = { edits: [], cursor: 0 }

export function Editor({ quick, images, image, onOpen, onSelect, onRemove, onConvert, hidden }: {
  quick?: DashboardTools['editor']
  hidden?: boolean
  images: WorkspaceImage[]
  image?: WorkspaceImage
  onOpen: (image: WorkspaceImage) => void
  onSelect: (id: string) => void
  onRemove: (id: string) => void
  onConvert: (image: WorkspaceImage) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [histories, setHistories] = useState<Record<string, History>>({})
  const [tool, setTool] = useState<Tool>('crop')
  const [color, setColor] = useState('#171717')
  const [border, setBorder] = useState(20)
  const [radius, setRadius] = useState(8)
  const [stroke, setStroke] = useState(4)
  const [font, setFont] = useState(24)
  const [text, setText] = useState('')
  const [drag, setDrag] = useState<{ start: Point; end: Point }>()
  const [decoded, setDecoded] = useState<{ id: string; input: ImageBitmap; original: ImageBitmap }>()
  const [size, setSize] = useState<{ width: number; height: number }>()
  const [error, setError] = useState('')
  const [exporting, setExporting] = useState(false)
  const id = image?.id
  const original = image?.original.file
  const source = image?.output ?? image?.input?.file ?? original
  const history = id ? histories[id] ?? emptyHistory : emptyHistory
  const drawable = Boolean(size && decoded?.id === id && !exporting)
  const pointerTool = tool !== 'rotate' && tool !== 'flip' && tool !== 'border'
  const colored = tool === 'text' || tool === 'arrow' || tool === 'rectangle' ||
    tool === 'ellipse' || tool === 'border' || tool === 'highlight'

  useEffect(() => {
    setDecoded(undefined)
    setSize(undefined)
    setDrag(undefined)
    setError('')
    if (!id || !original || !source) return
    let cancelled = false
    let base: ImageBitmap | undefined
    let working: ImageBitmap | undefined

    async function decode() {
      if (!id || !original || !source) return
      try {
        base = await decodeImage(original)
        if (cancelled) { base.close(); return }
        working = source === original ? base : await decodeImage(source)
        if (cancelled) { working.close(); return }
        setDecoded({ id, input: working, original: base })
      } catch {
        base?.close()
        if (!cancelled) setError('Obrázek se nepodařilo otevřít.')
      }
    }

    void decode()
    return () => {
      cancelled = true
      if (working && working !== base) working.close()
      base?.close()
    }
  }, [id, original, source])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !decoded || decoded.id !== id) return
    try {
      paintEdits(canvas, decoded.input, decoded.original, history.edits.slice(0, history.cursor))
      setSize({ width: canvas.width, height: canvas.height })
      setError('')
    } catch (failure) {
      setSize(undefined)
      setError(failure instanceof Error ? failure.message : 'Úpravu se nepodařilo použít.')
    }
    return () => { canvas.width = canvas.height = 0 }
  }, [decoded, history, id])

  function record(edit: ImageEdit) {
    if (!id) return
    const edits = [...history.edits.slice(0, history.cursor), edit]
    setHistories((list) => ({ ...list, [id]: { edits, cursor: edits.length } }))
  }

  function go(cursor: number) {
    if (!id || cursor < 0 || cursor > history.edits.length) return
    setHistories((list) => ({ ...list, [id]: { ...history, cursor } }))
    setDrag(undefined)
  }

  useImperativeHandle(quick, () => ({ open }))

  function open(file?: File) {
    if (!file) return
    const metadata = { bytes: file.size, format: file.type || undefined }
    onOpen({
      id: crypto.randomUUID(), source: 'local', original: { name: file.name, file, metadata },
      outputName: file.name, currentMetadata: metadata, status: 'ready',
    })
  }

  function point(event: PointerEvent<HTMLCanvasElement>): Point {
    const canvas = event.currentTarget
    const rect = canvas.getBoundingClientRect()
    return {
      x: Math.max(0, Math.min(canvas.width, Math.round((event.clientX - rect.left) * canvas.width / rect.width))),
      y: Math.max(0, Math.min(canvas.height, Math.round((event.clientY - rect.top) * canvas.height / rect.height))),
    }
  }

  function finish(event: PointerEvent<HTMLCanvasElement>) {
    if (!drag) return
    const end = point(event)
    const { start } = drag
    setDrag(undefined)
    const region = selection(start, end)
    if (tool === 'arrow') {
      if (region.width || region.height) record({ kind: 'arrow', start, end, size: stroke, color })
    } else if (region.width >= 1 && region.height >= 1) {
      if (tool === 'crop') record({ kind: 'crop', region })
      if (tool === 'blur') record({ kind: 'blur', region, radius })
      if (tool === 'highlight') record({ kind: 'highlight', region, color })
      if (tool === 'rectangle' || tool === 'ellipse') record({ kind: tool, region, color, size: stroke })
    }
  }

  async function exportImage(toConverter: boolean) {
    const canvas = canvasRef.current
    if (!canvas || !image || !drawable || !size) return
    setExporting(true)
    try {
      const file = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
      if (!file) throw new Error('Snímek se nepodařilo exportovat.')
      const name = safeFilename((image.outputName || image.original.name || 'obrazek').replace(/\.[^.]+$/, ''))
      if (toConverter) {
        const metadata = { ...size, format: file.type, bytes: file.size }
        onConvert({
          ...image, id: crypto.randomUUID(), input: { file, metadata }, output: undefined,
          outputName: webpName(name), currentMetadata: metadata, status: 'ready',
        })
      } else {
        downloadImage(file, `${name}-uprava.png`)
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Snímek se nepodařilo exportovat.')
    } finally {
      setExporting(false)
    }
  }

  const region = drag && selection(drag.start, drag.end)

  // #103 template C: the image on the left, the editing tools in the 320 px sidebar.
  return (
    <Screen hidden={hidden} title="Editor" label="Úpravy" data-image-tool="Úpravy" description="Ořez, otočení, popisky, tvary a rozmazání s historií kroků">
    <div className="flex min-h-full flex-col gap-3"
      onDragOver={(event) => { if (event.dataTransfer.types.includes('Files')) event.preventDefault() }}
      onDrop={(event) => { event.preventDefault(); open(event.dataTransfer.files[0]) }}>
      <div className="widget flex flex-wrap items-center gap-2">
        <input ref={inputRef} type="file" accept="image/*" hidden onChange={(event) => {
          open(event.currentTarget.files?.[0])
          event.currentTarget.value = ''
        }} />
        <button type="button" className={action} onClick={() => inputRef.current?.click()}>Otevřít obrázek</button>
        <span className="text-sm text-muted-foreground">nebo sem přetáhněte soubor</span>
        {image && (
          <>
            <label className="flex min-w-0 flex-wrap items-center gap-2 text-sm">Pracovní obrázek
              <select className={`${field} max-w-full`} value={id} onChange={(event) => onSelect(event.target.value)}>
                {images.map((item) => <option key={item.id} value={item.id}>{item.original.name ?? item.outputName ?? 'Obrázek'}</option>)}
              </select>
            </label>
            <button type="button" className={action} onClick={() => {
              setHistories(({ [image.id]: _removed, ...others }) => others)
              onRemove(image.id)
            }}>Odebrat z úprav</button>
          </>
        )}
      </div>
      {!image && <div className="widget grid min-h-56 place-items-center border-dashed text-sm text-muted-foreground">
        Přetáhněte sem obrázek, který chcete upravit.
      </div>}
      {image && (
        <>
          <div className="layout-sidebar min-h-0 flex-1 [block-size:auto]">
            <div className="flex min-h-0 min-w-0 flex-col gap-3">
          {error && <p role="alert" className="text-sm">{error}</p>}
          {!error && !size && <p role="status" className="text-sm">Otevírání obrázku…</p>}
          {size && <p className="text-sm">{image.original.name ?? 'Obrázek'} · {size.width} × {size.height} px</p>}
          <div className="widget grid min-h-48 place-items-center overflow-hidden bg-muted">
            <div hidden={!size} className="relative max-w-full">
              <canvas ref={canvasRef} aria-label="Náhled upravovaného obrázku"
                className={`block h-auto max-h-[58dvh] max-w-full touch-none ${pointerTool ? 'cursor-crosshair' : ''}`}
                onPointerDown={(event) => {
                  if (!drawable || !pointerTool || event.button !== 0 || !event.isPrimary) return
                  const start = point(event)
                  if (tool === 'text') {
                    if (text.trim()) record({ kind: 'text', point: start, text, color, size: font })
                    return
                  }
                  event.currentTarget.setPointerCapture(event.pointerId)
                  setDrag({ start, end: start })
                }}
                onPointerMove={(event) => { if (drag && event.isPrimary) setDrag({ ...drag, end: point(event) }) }}
                onPointerUp={finish} onPointerCancel={() => setDrag(undefined)}
                onLostPointerCapture={() => setDrag(undefined)} />
              {region && size && (
                <div className="pointer-events-none absolute border border-dashed border-white outline outline-primary"
                  style={{
                    left: `${region.x / size.width * 100}%`, top: `${region.y / size.height * 100}%`,
                    width: `${region.width / size.width * 100}%`, height: `${region.height / size.height * 100}%`,
                  }} />
              )}
            </div>
          </div>
            </div>
          <div className="widget min-h-0 space-y-3 overflow-auto">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Nástroje pro úpravy">
              {(Object.entries(tools) as [Tool, string][]).map(([key, title]) => (
                <button key={key} type="button" className={action}
                  aria-pressed={tool === key} onClick={() => { setTool(key); setDrag(undefined) }}>{title}</button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {tool === 'rotate' && <>
                <button type="button" className={action} disabled={!drawable} onClick={() => record({ kind: 'rotate', direction: -1 })}>Otočit vlevo</button>
                <button type="button" className={action} disabled={!drawable} onClick={() => record({ kind: 'rotate', direction: 1 })}>Otočit vpravo</button>
              </>}
              {tool === 'flip' && <>
                <button type="button" className={action} disabled={!drawable} onClick={() => record({ kind: 'flip', axis: 'horizontal' })}>Převrátit vodorovně</button>
                <button type="button" className={action} disabled={!drawable} onClick={() => record({ kind: 'flip', axis: 'vertical' })}>Převrátit svisle</button>
              </>}
              {colored && <label className="flex gap-2 text-sm">Barva
                <input type="color" value={color} onChange={(event) => setColor(event.target.value)} />
              </label>}
              {tool === 'border' && <>
                <label className="flex items-center gap-2 text-sm">Šířka okraje
                  <input type="range" min="1" max="200" value={border} onChange={(event) => setBorder(event.target.valueAsNumber)} />
                  {border} px
                </label>
                <button type="button" className={action} disabled={!drawable}
                  onClick={() => record({ kind: 'border', size: border, color })}>Přidat okraj</button>
              </>}
              {tool === 'blur' && <label className="flex items-center gap-2 text-sm">Síla rozmazání
                <input type="range" min="1" max="40" value={radius} onChange={(event) => setRadius(event.target.valueAsNumber)} />
                {radius} px
              </label>}
              {tool === 'text' && <>
                <label className="flex items-center gap-2 text-sm">Obsah textu
                  <input className={field} value={text} maxLength={200} onChange={(event) => setText(event.target.value)} />
                </label>
                <label className="flex items-center gap-2 text-sm">Velikost textu
                  <input type="range" min="8" max="120" value={font} onChange={(event) => setFont(event.target.valueAsNumber)} />
                  {font} px
                </label>
              </>}
              {(tool === 'arrow' || tool === 'rectangle' || tool === 'ellipse') && (
                <label className="flex items-center gap-2 text-sm">Tloušťka čáry
                  <input type="range" min="1" max="30" value={stroke} onChange={(event) => setStroke(event.target.valueAsNumber)} />
                  {stroke} px
                </label>
              )}
              {pointerTool && <p className="text-sm text-muted-foreground">{tool === 'text' ? 'Klikněte na místo pro text.' : 'Tažením v obrázku vyznačte oblast nebo směr.'}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={action} disabled={exporting || history.cursor === 0} onClick={() => go(history.cursor - 1)}>Zpět</button>
              <button type="button" className={action} disabled={exporting || history.cursor === history.edits.length} onClick={() => go(history.cursor + 1)}>Vpřed</button>
              <button type="button" className={action} disabled={exporting || !decoded} onClick={() => record({ kind: 'original' })}>Obnovit originál</button>
              <button type="button" className={action} disabled={!drawable} onClick={() => void exportImage(false)}>Stáhnout výsledek</button>
              <button type="button" className={action} disabled={!drawable} onClick={() => void exportImage(true)}>Výsledek do konvertoru</button>
            </div>
          </div>
          </div>
        </>
      )}
    </div>
    </Screen>
  )
}

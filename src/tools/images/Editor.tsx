import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import { ImageIcon, Redo2, Undo2 } from 'lucide-react'
import type { DashboardTools } from '../../app/dashboardTools'
import { Screen } from '../../components/shell/Screen'
import { paintEdits, type ImageEdit, type Point, type Region } from './imageEdits'
import { centered, type Size } from './editorRegion'
import { RenameImage } from './RenameImage'
import { EditorCanvas } from './EditorCanvas'
import { ColorChoice, dimensions, Parameters, Range, ToolRail, tools, type Tool } from './EditorTools'
import type { WorkspaceImage } from '../../core/data/imageWorkspace'
import { decodeImage, downloadImage, safeFilename, webpName } from '../../core/services/webp'
import './editor.css'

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
  const [names, setNames] = useState<Record<string, string>>({})
  const [histories, setHistories] = useState<Record<string, History>>({})
  const [tool, setTool] = useState<Tool>()
  const [ink, setInk] = useState('#ef4444')
  const [color, setColor] = useState('#171717')
  const [border, setBorder] = useState(20)
  const [intensity, setIntensity] = useState(75)
  const [pixelate, setPixelate] = useState(false)
  const [crop, setCrop] = useState<Region>()
  const [ratio, setRatio] = useState<number>()
  const [fit, setFit] = useState(false)
  const [over, setOver] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const [stroke, setStroke] = useState(4)
  const [font, setFont] = useState(24)
  const [text, setText] = useState('')
  const [decoded, setDecoded] = useState<{ id: string; input: ImageBitmap; original: ImageBitmap }>()
  const [size, setSize] = useState<Size>()
  const [error, setError] = useState('')
  const [exporting, setExporting] = useState(false)
  const id = image?.id
  const original = image?.original.file
  const source = image?.output ?? image?.input?.file ?? original
  const history = id ? histories[id] ?? emptyHistory : emptyHistory
  const drawable = Boolean(size && decoded?.id === id && !exporting)
  const last = history.edits[history.cursor - 1]
  const blur = tool === 'blur' && last?.kind === 'blur' ? last : undefined
  const lines = tool === 'arrow' || tool === 'rectangle' || tool === 'ellipse'
  function label(item: WorkspaceImage) {
    return names[item.id] ?? (item.input?.file instanceof File ? item.input.file.name :
      item.original.name ?? item.outputName ?? 'Obrázek')
  }
  const name = image ? label(image) : ''
  const customName = id ? names[id] : undefined
  const long = size && size.height > size.width * 2 && size.height > 540
  const restored = history.edits.slice(0, history.cursor).some(edit => edit.kind === 'original')

  useEffect(() => {
    setDecoded(undefined)
    setSize(undefined)
    setTool(undefined)
    setRatio(undefined)
    setCrop(undefined)
    setFit(false)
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

  useLayoutEffect(() => {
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

  useLayoutEffect(() => {
    stage.current?.scrollTo(0, 0)
  }, [id, size?.width, size?.height, fit])

  // Adjusting the selected blur refines one operation without stacking filters.
  function record(edit: ImageEdit, replaceBlur = false) {
    if (!id || exporting) return
    const edits = [...history.edits.slice(0, history.cursor - (replaceBlur ? 1 : 0)), edit]
    setHistories((list) => ({ ...list, [id]: { edits, cursor: edits.length } }))
  }

  function go(cursor: number) {
    if (!id || cursor < 0 || cursor > history.edits.length) return
    setHistories((list) => ({ ...list, [id]: { ...history, cursor } }))
    if (tool === 'crop') choose()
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

  function choose(next?: Tool) {
    setTool(next)
    setRatio(undefined)
    if (next === 'crop' && long) setFit(true)
    setCrop(next === 'crop' && size ? centered(size) : undefined)
  }

  function mask(region: Region) {
    record({ kind: 'blur', region, intensity: blur?.intensity ?? intensity, pixelate: blur?.pixelate ?? pixelate })
  }

  function finish(start: Point, end: Point, region: Region, adjust: boolean) {
    if (!drawable) return
    if (tool === 'text' && text.trim()) record({ kind: 'text', point: start, text, color, size: font })
    if (tool === 'arrow') record({ kind: 'arrow', start, end, size: stroke, color: ink })
    if (region.width < 1 || region.height < 1) return
    if (tool === 'crop') setCrop(region)
    if (tool === 'blur') {
      if (adjust && blur) record({ ...blur, region }, true)
      else mask(region)
    }
    if (tool === 'highlight') record({ kind: 'highlight', region, color })
    if (tool === 'rectangle' || tool === 'ellipse') record({ kind: tool, region, color: ink, size: stroke })
  }

  async function exportImage(toConverter: boolean) {
    const canvas = canvasRef.current
    if (!canvas || !image || !drawable || !size) return
    setExporting(true)
    try {
      const file = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
      if (canvasRef.current !== canvas) return
      if (!file) throw new Error('Snímek se nepodařilo exportovat.')
      const stem = customName ?? safeFilename((image.outputName || image.original.name || 'obrazek').replace(/\.[^.]+$/, ''))
      if (toConverter) {
        const metadata = { ...size, format: file.type, bytes: file.size }
        // Only the rendered PNG gets the new name. The source File stays intact for restore.
        const input = customName ? new File([file], stem + '.png', { type: file.type }) : file
        onConvert({
          ...image, id: crypto.randomUUID(), input: { file: input, metadata }, output: undefined,
          outputName: webpName(stem), currentMetadata: metadata, status: 'ready',
        })
      } else {
        downloadImage(file, customName ? stem + '.png' : stem + '-uprava.png')
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Snímek se nepodařilo exportovat.')
    } finally {
      setExporting(false)
    }
  }

  const actions = image && <div className="ed-actions">
    <div>
      <select aria-label="Pracovní obrázek" title={name} className="ui-field" value={id} disabled={exporting}
        onChange={event => onSelect(event.target.value)}>
        {images.map(item => <option key={item.id} value={item.id}>{label(item)}</option>)}
      </select>
      {!hidden && <RenameImage key={image.id} name={customName ?? name.replace(/\.[^.]+$/, '')} disabled={exporting}
        save={value => setNames(previous => ({ ...previous, [image.id]: value }))} />}
      {size && <span className="ed-dimensions">{dimensions(size)}</span>}
      <button className="ui-button" disabled={exporting} onClick={() => inputRef.current?.click()}>Otevřít</button>
      <button className="ui-button" title="Odebrat z úprav" disabled={exporting} onClick={() => {
        setNames(({ [image.id]: _removed, ...others }) => others)
        setHistories(({ [image.id]: _removed, ...others }) => others)
        onRemove(image.id)
      }}>Odebrat</button>
    </div>
    <div>
      <button className="ui-button" title="Zpět" aria-label="Zpět" disabled={exporting || !history.cursor}
        onClick={() => go(history.cursor - 1)}><Undo2 size={16} /></button>
      <button className="ui-button" title="Vpřed" aria-label="Vpřed" disabled={exporting || history.cursor === history.edits.length}
        onClick={() => go(history.cursor + 1)}><Redo2 size={16} /></button>
      <span className="mx-0.5 h-5 border-l border-border" />
      <button className="ui-button" disabled={exporting || !decoded || last?.kind === 'original' || (!last && source === original)}
        onClick={() => { choose(); record({ kind: 'original' }) }}>Obnovit originál</button>
    </div>
    <div>
      <button className="ui-button" disabled={!drawable || !!crop} onClick={() => void exportImage(true)}>Do WebP konvertoru</button>
      <button className="ui-button ui-button-primary" disabled={!drawable || !!crop}
        onClick={() => void exportImage(false)}>Stáhnout výsledek</button>
    </div>
  </div>

  return <Screen hidden={hidden} title="Editor" label="Úpravy" data-image-tool="Úpravy" data-editor=""
    description={!image ? 'Úpravy obrázků a anotace snímků obrazovky' : undefined} actions={actions}>
    <div className={image ? 'ed-work' : 'ed-empty widget'} data-over={over}
      onDragOver={event => {
        if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); setOver(true) }
      }}
      onDragLeave={event => {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setOver(false)
      }}
      onDrop={event => { event.preventDefault(); setOver(false); if (!exporting) open(event.dataTransfer.files[0]) }}>
      <input ref={inputRef} type="file" accept="image/*" hidden onChange={event => {
        open(event.currentTarget.files?.[0])
        event.currentTarget.value = ''
      }} />
      {!image ? <div className="ed-drop">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs"><ImageIcon size={24} /></div>
        <h2 className="mt-3 font-semibold">Přetáhněte sem obrázek</h2>
        <p className="text-[13px] text-muted-foreground">Podporované formáty PNG, JPG a WebP</p>
        <button className="ui-button ui-button-primary mt-4 px-5 py-2 text-[13px]" onClick={() => inputRef.current?.click()}>Vybrat obrázek</button>
      </div> : <>
        <ToolRail tool={tool} disabled={!drawable} choose={next => choose(tool === next ? undefined : next)} />
        <div className="ed-stage" ref={stage} role="region" aria-label="Pracovní plocha" tabIndex={0}>
          {!error && !size && <p role="status" className="m-auto text-sm">Otevírání obrázku…</p>}
          <EditorCanvas canvas={canvasRef} size={size} wide={!!long && !fit} tool={drawable ? tool : undefined}
            color={lines ? ink : color} stroke={stroke} ratio={ratio} region={crop ?? blur?.region} finish={finish} />
        </div>
        <aside className="panel ed-options" aria-label="Nastavení editoru">
          <h2>{tool ? tools[tool][0] : 'Parametry obrázku'}</h2>
          {error && <p role="alert" className="text-destructive">{error}</p>}
          {long && <button className="ui-button" onClick={() => setFit(!fit)}>{fit ? 'Na šířku' : 'Celý obrázek'}</button>}
          {!tool && size && <Parameters name={name} size={size} format={(restored ? original : source)?.type} />}
          {(lines || tool === 'text' || tool === 'border' || tool === 'highlight') &&
            <ColorChoice label={lines ? 'Barva čáry' : 'Barva'} value={lines ? ink : color} change={lines ? setInk : setColor} />}
          {lines && <div>
            <Range label="Tloušťka čáry" value={stroke} change={setStroke} max={30} />
            <div className="mt-2 grid grid-cols-4 gap-1.5">
              {[2,4,6,8].map(n => <button key={n} className="ui-button" aria-pressed={stroke === n}
                onClick={() => setStroke(n)}>{n} px</button>)}
            </div>
          </div>}
          {tool === 'crop' && size && crop && <>
            <div>
              <p className="ed-caption">Poměr stran</p>
              <div className="grid grid-cols-2 gap-1.5">
                {([undefined, 1, 4/3, 16/9]).map((value, i) => <button key={i} className="ui-button" aria-pressed={ratio === value}
                  onClick={() => { setRatio(value); if (value) setCrop(centered(size, value)) }}>
                  {['Volný','1 : 1','4 : 3','16 : 9'][i]}</button>)}
              </div>
            </div>
            <p className="ed-caption">Výsledný rozměr<strong>{dimensions(crop)}</strong></p>
            <div className="mt-auto grid gap-2">
              <button className="ui-button ui-button-primary" onClick={() => { record({ kind: 'crop', region: crop }); choose() }}>Potvrdit ořez</button>
              <button className="ui-button" onClick={() => choose()}>Zrušit ořez</button>
            </div>
          </>}
          {tool === 'blur' && <>
            <div>
              <p className="ed-caption">Typ</p>
              <div className="grid grid-cols-2 gap-1.5">
                {['Rozmazání', 'Pixelizace'].map((label, i) => <button className="ui-button" key={label}
                  aria-pressed={!!(blur ? blur.pixelate : pixelate) === !!i} onClick={() => {
                    setPixelate(!!i)
                    if (blur) record({ ...blur, pixelate: !!i }, true)
                  }}>{label}</button>)}
              </div>
            </div>
            <Range label="Intenzita" value={blur?.intensity ?? intensity} unit="%" max={100}
              change={n => {
                setIntensity(n)
                if (blur) record({ ...blur, intensity: n }, true)
              }} />
            <button className="ui-button mt-auto" disabled={!blur} onClick={() => go(history.cursor - 1)}>Odebrat vybranou oblast</button>
          </>}
          {tool === 'text' && <>
            <label>Obsah textu<input className="ui-field mt-1 w-full" value={text} maxLength={200} onChange={event => setText(event.target.value)} /></label>
            <Range label="Velikost textu" value={font} min={8} max={120} change={setFont} />
            <p className="ed-note">Klikněte na místo pro text.</p>
          </>}
          {tool === 'rotate' && <>
            <button className="ui-button" onClick={() => record({ kind: 'rotate', direction: -1 })}>Otočit vlevo</button>
            <button className="ui-button" onClick={() => record({ kind: 'rotate', direction: 1 })}>Otočit vpravo</button>
          </>}
          {tool === 'flip' && <>
            <button className="ui-button" onClick={() => record({ kind: 'flip', axis: 'horizontal' })}>Převrátit vodorovně</button>
            <button className="ui-button" onClick={() => record({ kind: 'flip', axis: 'vertical' })}>Převrátit svisle</button>
          </>}
          {tool === 'border' && <>
            <Range label="Šířka okraje" value={border} max={200} change={setBorder} />
            <button className="ui-button" onClick={() => record({ kind: 'border', size: border, color })}>Přidat okraj</button>
          </>}
        </aside>
      </>}
    </div>
  </Screen>
}

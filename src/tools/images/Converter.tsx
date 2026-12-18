import { useImperativeHandle } from 'react'
import type { DashboardTools } from '../../app/dashboardTools'
import { useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { Screen } from '../../components/shell/Screen'
import { ArrowRight, FileArchive, ImagePlus, Plus, Trash2 } from 'lucide-react'
import type { WorkspaceImage } from '../../core/data/imageWorkspace'
import { convertWebp, downloadWebpZip, inspectImage, webpName } from '../../core/services/webp'
import { WebpCard, type ConversionImage } from './WebpCard'
import { bytes, Savings, WebpComparison } from './WebpComparison'
import { initialSettings, validSettings, WebpSettings } from './WebpSettings'

type Job = { kind: 'loading' | 'converting' | 'zip'; ids: Map<string, number>; done: number }

function reason(error: unknown) {
  return error instanceof Error && !(error instanceof DOMException) ? error.message : 'Prohlížeč nedokázal obrázek zpracovat.'
}

function total(images: WorkspaceImage[]) {
  return images.reduce((sum, image) => sum + ((image.input ?? image.original).file?.size ?? 0), 0)
}

export function Converter({ quick, images, setImages, onEdit, hidden }: {
  quick?: DashboardTools['converter']
  hidden?: boolean
  images: WorkspaceImage[]
  setImages: Dispatch<SetStateAction<WorkspaceImage[]>>
  onEdit: (image: WorkspaceImage) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const operation = useRef<AbortController | null>(null)
  const [settings, setSettings] = useState(initialSettings)
  const [job, setJob] = useState<Job>()
  const [message, setMessage] = useState('')
  const [compare, setCompare] = useState<WorkspaceImage>()
  const busy = Boolean(job)
  const valid = validSettings(settings)
  const results = images.filter(image => image.output)
  const before = total(results)
  const after = results.reduce((sum, image) => sum + image.output!.size, 0)
  const done = job?.done ?? 0

  function update(id: string, patch: Partial<ConversionImage>) {
    setImages(current => current.map(image => image.id === id ? { ...image, ...patch } : image))
  }

  // Keep the last good output until the new one commits. A cancelled encode
  // may still finish inside Chrome, but cannot overwrite an accepted result.
  async function process(kind: Job['kind'], items: WorkspaceImage[]) {
    if (operation.current || !items.length) return
    const controller = new AbortController()
    operation.current = controller
    const ids = new Map(items.map((image,index) => [image.id,index]))
    const { quality, lossless, resize, resizeEnabled, transparent, background, preserveExif } = settings
    setMessage('')
    setJob({ kind, ids, done: 0 })
    let finished = 0
    try {
      if (kind === 'zip') {
        await downloadWebpZip(items)
        return
      }
      for (const image of items) {
        if (controller.signal.aborted) break
        const input = image.input ?? image.original
        try {
          if (!input.file) throw new Error('Chybí vstupní soubor.')
          if (kind === 'loading') {
            const metadata = { ...input.metadata, ...await inspectImage(input.file) }
            update(image.id, { original: { ...image.original, metadata }, currentMetadata: metadata, status: 'ready' })
          } else {
            const result = await convertWebp(input.file, lossless ? 'lossless' : quality, resizeEnabled ? resize : undefined,
              transparent ? undefined : background, preserveExif)
            if (controller.signal.aborted) break
            const { inputSize, ...output } = result
            const metadata = { ...input.metadata, ...inputSize }
            const source = image.input ? { input: { ...image.input, metadata } } : { original: { ...image.original, metadata } }
            update(image.id, { ...source, ...output, status: 'complete', failure: undefined })
          }
        } catch (error) {
          if (controller.signal.aborted) break
          update(image.id, { status: 'error', failure: reason(error) })
        }
        finished++
        setJob({ kind, ids, done: finished })
      }
      if (controller.signal.aborted) setMessage('Převod zrušen. Zpracováno ' + finished + ' z ' + items.length + '. Hotové výsledky zůstávají.')
    } catch {
      setMessage(kind === 'zip' ? 'ZIP se nepodařilo vytvořit. Stáhněte výsledky jednotlivě.' : 'Zpracování se přerušilo.')
    } finally {
      operation.current = null
      setJob(undefined)
    }
  }

  useImperativeHandle(quick, () => ({ add }))

  function add(files: FileList) {
    if (operation.current || !files.length) return false
    const added = Array.from(files, (file): WorkspaceImage => ({
      id: crypto.randomUUID(), source: 'local',
      original: { name: file.name, file, metadata: { bytes: file.size, format: file.type || file.name.match(/\.([a-z0-9]{1,8})$/i)?.[1] } },
      outputName: webpName(file.name.replace(/\.[^.]+$/, '')), currentMetadata: {}, status: 'processing',
    }))
    setImages(current => [...current, ...added])
    void process('loading', added)
    return true
  }

  function remove(id?: string) {
    setMessage('')
    setImages(current => id ? current.filter(image => image.id !== id) : [])
  }

  function edit({ id, source, sourceUrl, original, input, output, currentMetadata, outputName }: WorkspaceImage) {
    onEdit({ id, source, sourceUrl, original, input, output, currentMetadata, outputName: webpName(outputName),
      status: output ? 'complete' : 'ready' })
  }

  // #103 template C: files on the left, output settings in the 320 px sidebar; actions in the title band.
  return <Screen hidden={hidden} title="WebP Konvertor" data-webp="" data-image-tool="Konvertor"
    description="Hromadný převod formátů JPG, PNG, GIF, SVG, ICO, BMP a AVIF do WebP"
    actions={images.length > 0 && <>
        <button type="button" className="ui-button" disabled={busy} onClick={() => inputRef.current?.click()}><Plus size={15}/>Přidat další</button>
        <button type="button" className="ui-button" disabled={busy} onClick={() => remove()}><Trash2 size={15}/>Odstranit vše</button>
        <button type="button" className="ui-button" disabled={busy || !results.length}
          onClick={() => void process('zip', results)}><FileArchive size={15}/>Stáhnout ZIP</button>
        {job?.kind === 'converting' ?
          <button type="button" className="ui-button ui-button-primary" onClick={() => {
            operation.current?.abort()
            setMessage('Zastavuji převod…')
          }}>Zrušit převod</button> :
          <button type="button" className="ui-button ui-button-primary" disabled={busy || !valid}
            onClick={() => void process('converting', images)}>Převést vše<ArrowRight size={15}/></button>}
      </>}>
    <div className="layout-sidebar">
      <div className="flex min-h-0 min-w-0 flex-col gap-3 p-0.5"
        onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = busy ? 'none' : 'copy' }}
        onDrop={event => { event.preventDefault(); add(event.dataTransfer.files) }}>
        <input type="file" accept="image/*,.ico,.avif,.svg" multiple hidden ref={inputRef}
          onChange={event => { if (event.currentTarget.files) add(event.currentTarget.files); event.currentTarget.value = '' }}/>
        <div className="widget flex min-h-16 flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm tabular-nums">
          <div>
            <p className="font-medium">Vstupní soubory · {images.length}</p>
            <p className="text-xs text-muted-foreground">{bytes(total(images))} celkem · Výstup .webp</p>
          </div>
          {job ? <div className="grid min-w-40 flex-1 gap-1 text-right text-xs" role="status">
            {job.kind === 'zip' ? 'Připravuji ZIP…' : <>
              {job.kind === 'loading' ? 'Načítání' : 'Zpracováno'} {done} z {job.ids.size}
              <progress aria-label="Dokončené soubory" className="h-1.5 w-full" value={done} max={job.ids.size} />
            </>}
          </div> : results.length > 0 && <>
            <div>
              <p className="font-medium">Hotovo · {results.length} z {images.length}</p>
              <p className="text-xs">{bytes(before)} → {bytes(after)}</p>
            </div>
            <Savings before={before} after={after}/>
          </>}
        </div>
        {message && <p role="status" className="text-sm">{message}</p>}
        {images.length === 0 ?
          <button type="button" className="widget flex min-h-64 flex-1 cursor-pointer flex-col items-center justify-center gap-2 border-2 border-dashed border-input text-center hover:border-foreground"
            onClick={() => inputRef.current?.click()}>
            <span className="mb-2 rounded-full bg-muted p-4"><ImagePlus size={30} strokeWidth={1.5}/></span>
            <strong className="font-semibold">Přetáhněte obrázky sem nebo klikněte pro výběr</strong>
            <span className="text-sm text-muted-foreground">Maximální velikost souboru je 40 MB</span>
            <span className="ui-button ui-button-primary mt-3">Vybrat obrázky</span>
          </button> :
          <div data-webp-grid="" className="@container min-h-0 min-w-0 flex-1 overflow-y-auto">
            <div className="grid auto-rows-fr grid-cols-1 gap-3 p-0.5 @[30rem]:grid-cols-2 @[45rem]:grid-cols-3 @[61rem]:grid-cols-4">
              {images.map(image => {
                const index = job?.kind === 'converting' ? (job.ids.get(image.id) ?? -1) : -1
                return <WebpCard key={image.id} image={image} busy={busy} valid={valid}
                  pending={index < done ? undefined : index === done ? 'converting' : 'waiting'}
                  onConvert={() => void process('converting', [image])} onEdit={edit} onCompare={() => setCompare(image)}
                  onRename={outputName => update(image.id, { outputName })} onRemove={() => remove(image.id)}/>
              })}
            </div>
          </div>}
      </div>
      <div className="min-h-0 overflow-auto p-0.5"><WebpSettings settings={settings} setSettings={setSettings} busy={busy}/></div>
    </div>
    {compare && <WebpComparison image={compare} onClose={() => setCompare(undefined)} onEdit={() => edit(compare)}/>}
  </Screen>
}

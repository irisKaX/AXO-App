import { useImperativeHandle } from 'react'
import type { DashboardTools } from '../../app/dashboardTools'
import { nativeApp, type BridgePort } from '../../core/bridge/bridge'
import { Screen } from '../../components/shell/Screen'
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { Archive, Camera, Check, Copy, Crop, Download, FileImage, GalleryHorizontalEnd, Monitor, MousePointer2,
  PanelsTopLeft, Pencil, Plus, RefreshCw, Scan, Trash2 } from 'lucide-react'
import { ImagePreview } from './ImagePreview'
import type { WorkspaceImage } from '../../core/data/imageWorkspace'
import { pageAddress } from '../../core/data/identity'
import { takeScreenshot, type ScreenshotMode } from '../../core/bridge/screenshot'
import { downloadImage, downloadZip } from '../../core/services/webp'
import { bytes } from './WebpComparison'
import { ScreenshotCanvas } from './ScreenshotCanvas'
import { ScreenshotCrop } from './ScreenshotCrop'
import { encode, filename, modes, transfer, type Shot } from './screenshotFiles'

const icons = { full: PanelsTopLeft, viewport: Monitor, element: MousePointer2, area: Scan }
// #103 template C: preview and recent shots, the capture settings in the 320 px sidebar.
const panels = 'layout-sidebar min-h-0 flex-1 [block-size:auto]'
const headings = { start: 'Snímek celé stránky, viditelné oblasti, prvku nebo vlastního výřezu', gallery: 'Galerie snímků', result: 'Výsledek snímání', crop: 'Ořez screenshotu' }
type View = keyof typeof headings
type Preview = { scaled?: boolean; mode: 'viewport' | 'full'; key: string; port: BridgePort; file: Blob; width: number; height: number; at: Date }

export function Screenshot({ storage, quick, port, selected, sourceTab, sourceUrl, images, setImages, onImport, onEdit, hidden }: {
  storage: Pick<DashboardTools, 'cacheRevision' | 'setPreviewSize' | 'fileRevision'>
  quick?: DashboardTools['screenshot']
  hidden?: boolean
  port?: BridgePort
  selected: boolean
  sourceTab?: number
  sourceUrl?: string
  images: Shot[]
  setImages: Dispatch<SetStateAction<Shot[]>>
  onImport: (image: WorkspaceImage) => void
  onEdit: (image: WorkspaceImage) => void
}) {
  const [mode, setMode] = useState<ScreenshotMode>('viewport')
  const [selector, setSelector] = useState('')
  const [webp, setWebp] = useState(false)
  const [countdown, setCountdown] = useState(false)
  const [hideFixed, setHideFixed] = useState(false)
  const [preview, setPreview] = useState<Preview>()
  const [view, setView] = useState<View>('start')
  const [active, setActive] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [checked, setChecked] = useState<Set<string>>(new Set())
  const [deleting, setDeleting] = useState<ReadonlySet<string>>(new Set())
  const confirmation = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLSpanElement>(null)
  const operation = useRef<AbortController | null>(null)
  const shot = images.find(image => image.id === active)
  const address = selected && sourceUrl ? pageAddress(sourceUrl)?.href : undefined
  const ready = selected && !!port
  const key = JSON.stringify([sourceTab, sourceUrl, selected])
  // Element/area require an interactive selection. Their setup still shows the visible page.
  const previewMode = mode === 'full' ? 'full' : 'viewport'
  const current = preview?.mode === previewMode && preview.key === key && port === preview.port ? preview : undefined
  useEffect(() => () => operation.current?.abort(), [])
  useEffect(() => {
    setPreview(undefined)
    if (!port || sourceTab === undefined) return
    const invalidate = (event: { type: string; tabId?: number }) => {
      if (event.type === 'AXO_TAB_CHANGED' && event.tabId === sourceTab) setPreview(undefined)
    }
    port.onMessage.addListener(invalidate)
    return () => port.onMessage.removeListener(invalidate)
  }, [key, sourceTab, port])

  useEffect(() => {
    storage.setPreviewSize(preview?.file.size ?? 0)
  }, [storage.setPreviewSize, preview])
  useEffect(() => {
    if (storage.cacheRevision) setPreview(undefined)
  }, [storage.cacheRevision])
  useEffect(() => {
    if (!storage.fileRevision) return
    operation.current?.abort()
    setView('start')
    setActive('')
    setChecked(new Set())
    setDeleting(new Set())
  }, [storage.fileRevision])

  function show(next: View, id = '') {
    setView(next)
    setActive(id)
    setError('')
    setMessage('')
    requestAnimationFrame(() => {
      heading.current?.closest('.screen')?.querySelector('.screen-body')?.scrollTo(0, 0)
      heading.current?.focus({ preventScroll: true })
    })
  }

  function update(id: string, patch: Partial<Shot>) {
    setImages(list => list.map(item => item.id === id ? { ...item, ...patch } : item))
  }

  async function run(status: string, task: (signal: AbortSignal) => Promise<void>, success = '') {
    if (operation.current) return
    const controller = new AbortController()
    operation.current = controller
    setBusy(true)
    setError('')
    setMessage(status)
    try {
      await task(controller.signal)
      setMessage(success)
    } catch (failure) {
      setMessage('')
      setError(controller.signal.aborted ? 'Akce byla zrušena.' :
        failure instanceof Error ? failure.message : 'Akci se nepodařilo dokončit.')
    } finally {
      operation.current = null
      setBusy(false)
    }
  }

  useImperativeHandle(quick, () => ({ open(action) {
    if (operation.current) return
    if (action === 'result') show('result', images[0]?.id)
    else if (action === 'gallery' || action === 'start') show(action)
    else {
      show('start')
      setMode(action)
      setSelector('')
      capture(false, action)
    }
  } }))

  function capture(refresh = false, requested?: ScreenshotMode) {
    if (!selected || !port) return
    const chosen = refresh ? previewMode : requested ?? mode
    setPreview(undefined)
    void run('Otevírání vybrané karty…', async signal => {
      const result = await takeScreenshot(port, chosen, !requested && !refresh && chosen === 'element' ? selector.trim() : '',
        signal, setMessage, !refresh && nativeApp ? { hideFixed, countdown } : {})
      const at = new Date()
      if (refresh) {
        setPreview({ ...result, at, key, port, mode: previewMode })
        return
      }
      const original = await encode(result.file, webp ? 'image/webp' : 'image/png')
      signal.throwIfAborted()
      const id = crypto.randomUUID()
      const name = 'screenshot-' + at.toISOString().replace(/[:.]/g, '-')
      setImages(list => [{ id, name, at, mode: chosen, scaled: result.scaled, url: address, original, file: original, width: result.width, height: result.height }, ...list])
      show('result', id)
    })
  }

  function askDelete(ids: ReadonlySet<string>) {
    setDeleting(new Set(ids))
    confirmation.current?.showModal()
  }

  function remove() {
    confirmation.current?.close()
    setImages(list => list.filter(item => !deleting.has(item.id)))
    setChecked(previous => new Set([...previous].filter(id => !deleting.has(id))))
    if (deleting.has(active)) show(images.length > deleting.size ? 'gallery' : 'start')
  }

  function details(item: Shot, compact = false) {
    const { width, height } = item.crop ?? item
    const format = item.file.type === 'image/webp' ? 'WebP' : 'PNG'
    const actions = [
      { label: 'Stáhnout ' + format, Icon: Download, execute: () => downloadImage(item.file, filename(item)) },
      { label: 'Oříznout', Icon: Crop, execute: () => show('crop', item.id) },
      { label: 'Upravit snímek', Icon: Pencil, execute: () => onEdit(transfer(item)) },
      { label: 'Kopírovat snímek', Icon: Copy, execute: () => run('Kopírování…', async signal => {
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': encode(item.file, 'image/png') })])
        } catch { throw new Error('Zápis obrázku do schránky se nezdařil. Zkontrolujte přístup ke schránce.') }
        signal.throwIfAborted()
      }, 'Snímek zkopírován.') },
      { label: 'Odeslat snímek do konvertoru', Icon: FileImage, execute: () => onImport(transfer(item, true)) },
      { label: 'Smazat snímek', Icon: Trash2, execute: () => askDelete(new Set([item.id])) },
    ]
    return <div className={compact ? 'space-y-2' : 'widget min-w-0 space-y-3'}>
      {!compact && <p className="flex items-center gap-2 text-sm"><Check size={16} />V galerii této relace</p>}
      <label className="grid gap-1 text-sm"><span className={compact ? 'sr-only' : ''}>Název snímku</span>
        <input className="ui-field min-w-0 w-full" value={item.name} title={filename(item)} maxLength={150}
          onChange={event => update(item.id, { name: event.target.value })}
          onBlur={() => update(item.id, { name: filename(item).replace(/\.[^.]+$/, '') })} /></label>
      <div className="space-y-1 text-xs text-muted-foreground">
        <p>{width} × {height} px · {format} · {bytes(item.file.size)}{item.scaled && ' · Zmenšeno kvůli limitu velikosti'}</p>
        <p>{modes[item.mode]} · {item.at.toLocaleString('cs-CZ')}</p>
        {!compact && <p className="break-all">{item.url || 'Zdroj není dostupný'}</p>}
      </div>
      <div className={compact ? 'flex flex-wrap gap-1' : 'grid gap-2'}>
        {actions.map(({ label, Icon, execute }, i) => <button key={label} title={i === 2 ? 'Otevřít v AXO Editoru' : label}
          className={'ui-button ' + (compact ? 'flex-1 px-1' : i === 0 ? 'ui-button-primary min-h-10' : '')}
          onClick={execute}><Icon size={16} /><span className={compact ? 'sr-only' : ''}>{label}</span></button>)}
      </div>
    </div>
  }

  // The current view is named in the title band and receives focus when it changes.
  return <Screen hidden={hidden} title="Screenshot" label="Screenshot Tool" data-image-tool="Screenshot" data-shot-count={images.length}
    description={<span className="outline-none" ref={heading} tabIndex={-1} data-shot-view={view}>{headings[view]}</span>}
    actions={<>
      {view !== 'gallery' && view !== 'crop' && <button className="ui-button" disabled={busy} onClick={() => show('gallery')}>
        <GalleryHorizontalEnd size={16} />Galerie snímků ({images.length})</button>}
      {view !== 'start' && view !== 'crop' && <button className="ui-button" disabled={busy} onClick={() => show('start')}>
        <Plus size={16} />Nový snímek</button>}
    </>}>
  <div className="@container flex min-h-full flex-col gap-3 text-sm">
    {message && <div className="flex flex-wrap items-center gap-2"><p role="status">{message}</p>
      {busy && view === 'start' && <button className="ui-button" onClick={() => operation.current?.abort()}>Zrušit snímání</button>}</div>}
    {error && <p className="rounded border border-border p-3" role="alert">{error}</p>}
    <fieldset disabled={busy} className="contents">
      {view === 'start' && <div className={panels}>
        <div className="flex min-w-0 flex-col gap-3">
          <div className="widget flex min-w-0 flex-1 flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex-1 basis-32">
                <h3 className="font-semibold">Vybraná stránka</h3>
                <p className="truncate text-xs text-muted-foreground" title={address}>{address ?? 'V horní liště vyberte URL'}</p>
              </div>
              <button className="ui-button" disabled={!ready} onClick={() => capture(true)}><RefreshCw size={15} />Obnovit náhled</button>
            </div>
            <div data-shot-preview tabIndex={current?.mode === 'full' ? 0 : undefined}
              role={current ? 'region' : undefined} aria-label={current ? 'Náhled vybrané stránky' : undefined}
              className={current?.mode === 'full'
                ? 'h-44 flex-auto overflow-auto rounded bg-muted [contain:size] [&_img]:h-auto'
                : 'grid min-h-44 flex-1 place-content-center rounded bg-muted text-center [&_img]:h-auto [&_img]:max-h-[36dvh]'}>
              {current ? <ImagePreview file={current.file} label="Náhled vybrané stránky" /> :
                <div className="max-w-80 space-y-2 p-4 text-muted-foreground"><Monitor className="mx-auto" size={30} />
                  <p>{ready ? 'Obnovte náhled nebo rovnou pořiďte snímek.' : 'Náhled bude k dispozici po výběru a připojení stránky.'}</p></div>}
            </div>
            {current && <p className="text-xs text-muted-foreground">{current.width} × {current.height} px · {modes[current.mode]} · Náhled z {current.at.toLocaleTimeString('cs-CZ')}{current.scaled && ' · Zmenšeno kvůli limitu velikosti'}</p>}
          </div>
          <div className="widget space-y-2">
            <h3 className="font-semibold">Poslední snímky</h3>
            {images.length ? <div className="grid grid-cols-4 gap-2">
              {images.slice(0, 4).map(item => <button key={item.id} className="min-w-0 cursor-pointer rounded hover:ring-1 [&_img]:h-16 [&_img]:object-cover [&_img]:object-top"
                title={filename(item)} onClick={() => show('result', item.id)}><ImagePreview file={item.file} label={filename(item)} /></button>)}
            </div> : <p className="text-muted-foreground">Zatím žádné snímky. Galerie se uchovává do zavření nebo obnovení AXO.</p>}
          </div>
        </div>
        <div className="widget space-y-3">
          <h3 className="font-semibold">Režim snímku</h3>
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(modes) as ScreenshotMode[]).map(key => {
              const Icon = icons[key]
              return <button key={key} className="ui-button flex-col px-1 py-3" aria-pressed={mode === key} data-mode={key}
                onClick={() => setMode(key)}><Icon size={21} />{modes[key]}</button>
            })}
          </div>
          {mode === 'element' && <label className="grid gap-1">CSS selektor (volitelný)
            <input className="ui-field min-w-0" value={selector} maxLength={2000} placeholder="Např. main" onChange={event => setSelector(event.target.value)} />
            <span className="text-xs">Bez selektoru klikněte na prvek na stránce.</span></label>}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><h4>Formát</h4>
              <div className="flex flex-wrap gap-1">{['PNG', 'WebP'].map((label, i) =>
                <button key={label} className="ui-button flex-1 px-2" aria-pressed={webp === !!i} onClick={() => setWebp(!!i)}>{label}</button>)}</div>
            </div>
            <div className="space-y-1"><h4>Prodleva</h4>
              <div className="flex flex-wrap gap-1">{['Bez', '3 s'].map((label, i) =>
                <button key={label} disabled={!nativeApp} className="ui-button flex-1 px-2" aria-pressed={countdown === !!i} onClick={() => setCountdown(!!i)}>{label}</button>)}</div>
            </div>
          </div>
          <label className="flex items-center gap-2"><input type="checkbox" className="accent-primary" disabled={!nativeApp}
            checked={hideFixed} onChange={event => setHideFixed(event.target.checked)} />Skrýt fixní lišty</label>
          {!nativeApp && <p className="text-xs">Prodleva a skrytí lišt jsou dostupné v nativním AXO.</p>}
          <button className="ui-button ui-button-primary min-h-11 w-full" disabled={!ready} onClick={() => capture()}><Camera size={18} />Pořídit snímek</button>
          <p className="text-xs leading-relaxed text-muted-foreground">{!selected ? 'Nejprve vyberte URL v horní liště.' : !port ?
            'Pro snímání připojte Data Bridge 0.4.3 nebo novější.' :
            'Chrome může i při povoleném čtení webu vyžádat potvrzení snímání. Na vybrané kartě při výzvě nebo odznaku ! potvrďte ikonou AXO či zkratkou rozšíření (výchozí Alt + Shift + S). Návrat do AXO čekání zruší. Během snímání použijte Esc.'}</p>
        </div>
      </div>}
      {view === 'result' && shot && <article className={panels}>
        <ScreenshotCanvas key={shot.id} fitWidth={shot.mode === 'full' && !shot.crop} file={shot.file} width={shot.crop?.width ?? shot.width} height={shot.crop?.height ?? shot.height} name={filename(shot)} />
        {details(shot)}
      </article>}
      {view === 'crop' && shot && <div className={panels}>
        <ScreenshotCrop shot={shot} cancel={() => show('result', shot.id)} apply={crop => run('Ukládání výřezu…', async signal => {
          const file = await encode(shot.original, shot.original.type, crop)
          signal.throwIfAborted()
          update(shot.id, { crop, file })
          show('result', shot.id)
        })} />
      </div>}
      {view === 'gallery' && <div className="space-y-3">
        <p className="text-muted-foreground">Galerie této relace se vyprázdní zavřením nebo obnovením AXO. Důležité snímky si stáhněte.</p>
        {!images.length ? <p className="widget">Zatím žádné snímky. Začněte tlačítkem Nový snímek.</p> : <>
          <div className="flex flex-wrap items-center gap-2">
            <button className="ui-button" onClick={() => setChecked(checked.size === images.length ? new Set() : new Set(images.map(item => item.id)))}>
              {checked.size === images.length ? 'Zrušit výběr' : 'Vybrat vše'}</button>
            <button className="ui-button" disabled={!checked.size} onClick={() => run('Příprava archivu…', signal =>
              downloadZip(images.filter(item => checked.has(item.id)).map(item => ({ blob: item.file, name: filename(item) })), 'screenshoty.zip', signal))}>
              <Archive size={16} />Stáhnout ZIP ({checked.size})</button>
            <button className="ui-button" disabled={!checked.size} aria-haspopup="dialog" onClick={() => askDelete(checked)}>Smazat vybrané ({checked.size})</button>
          </div>
          <div className="grid max-h-[50dvh] gap-3 overflow-auto p-1 @[32rem]:grid-cols-2 @[49rem]:grid-cols-3 @[66rem]:grid-cols-4">
            {images.map(item => <article key={item.id} className="widget relative min-w-0 space-y-2 p-3 has-checked:ring-1">
              <button className="block w-full cursor-zoom-in" onClick={() => show('result', item.id)}><ImagePreview file={item.file} label={filename(item)} /></button>
              <label className="absolute top-4 left-4 flex rounded bg-card p-1.5 shadow">
                <input type="checkbox" className="size-4 accent-primary" checked={checked.has(item.id)} onChange={e => {
                  const next = new Set(checked)
                  if (e.target.checked) next.add(item.id)
                  else next.delete(item.id)
                  setChecked(next)
                }} /><span className="sr-only">Vybrat snímek {filename(item)}</span>
              </label>
              {details(item, true)}
            </article>)}
          </div>
        </>}
      </div>}
    </fieldset>
    <dialog ref={confirmation} aria-label="Smazat snímky?" className="m-auto w-[min(440px,90vw)] rounded-lg border border-border bg-card p-5 backdrop:bg-black/25">
      <h2 className="mb-3 font-semibold">Smazat snímky z galerie ({deleting.size})?</h2>
      <p>Tuto akci nelze vrátit.</p>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button className="ui-button" onClick={() => confirmation.current?.close()}>Zrušit</button>
        <button className="ui-button ui-button-primary" onClick={remove}>Smazat snímky</button>
      </div>
    </dialog>
  </div>
  </Screen>
}

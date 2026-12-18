import { useEffect, useRef, useState } from 'react'
import { Camera, Download, Info, RotateCw, Square, ZoomIn } from 'lucide-react'
import type { Diagnostics } from '../../core/collector/diagnostics'
import { downloadImage } from '../../core/services/webp'
import { devices, type State } from '../preflight/Responsive'
import { useSectionSummary } from './summary'

type Frame = State['frames'][number]
const time = (at: number) => new Date(at).toLocaleString('cs', { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })

/** One captured page as a scrollable image; the object URL lives as long as the frame. */
function useObjectUrl(file?: Blob) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!file) return setUrl(undefined)
    const next = URL.createObjectURL(file)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [file])
  return url
}

function DeviceFrame({ frame, label, sync, onScroll, register }: { frame: Frame; label: string; sync: boolean
  onScroll: (from: HTMLDivElement) => void; register: (element: HTMLDivElement | null) => void }) {
  const url = useObjectUrl(frame.file)
  const fit = { width: (100 * frame.layout.content / frame.layout.width) + '%' }
  return <div ref={register} role="region" tabIndex={0} aria-label={`Posouvat stránku · ${label} · ${frame.viewportWidth} × ${frame.viewportHeight} CSS px`}
    className="device-screen" style={{ aspectRatio: frame.layout.width + ' / ' + frame.viewportHeight }}
    onScroll={event => { if (sync) onScroll(event.currentTarget) }}>
    {url && <img className="block h-auto max-w-none" style={fit} alt={'Celá stránka · ' + label} src={url} />}
  </div>
}

/**
 * #94 I11 Basic UI: the three widths as thin device frames that scroll on their own (synchronised scrolling is off by
 * default), each with zoom, download and its own retry. The capture service, its waits and its failure reasons are the
 * shared ones from Preflight (#110); renders live in this session only.
 */
export function InspectorDisplay({ diagnostics, state }: { diagnostics?: Diagnostics; state: State }) {
  const [sync, setSync] = useState(false)
  const [info, setInfo] = useState(false)
  const [zoomed, setZoomed] = useState<number>()
  const screens = useRef(new Map<number, HTMLDivElement>())
  const moving = useRef(false)
  useSectionSummary(state.busy ? 'Probíhá snímání' : state.at ? 'Poslední snímání · ' + time(state.at) : 'Zatím nenasnímáno')
  function follow(from: HTMLDivElement) {
    if (moving.current) return
    moving.current = true
    const ratio = from.scrollTop / Math.max(1, from.scrollHeight - from.clientHeight)
    for (const element of screens.current.values()) if (element !== from) element.scrollTop = ratio * (element.scrollHeight - element.clientHeight)
    requestAnimationFrame(() => { moving.current = false })
  }
  const failure = (requested: number) => state.failures?.find(f => f.requested === requested)?.message ?? (!state.busy && state.failed === requested ? state.message : undefined)
  return <div className="space-y-3 text-sm" data-display="">
    <div className="inspector-filters flex flex-wrap items-center gap-3">
      <p role="status" className="min-w-0 flex-1 text-xs text-muted-foreground">{state.message}</p>
      <label className="switch"><input type="checkbox" role="switch" checked={sync} onChange={e => setSync(e.target.checked)} /><span aria-hidden />Synchronizovat posouvání</label>
      <button type="button" className="icon-button" aria-pressed={info} aria-label="Jak snímání funguje" title="Jak snímání funguje" onClick={() => setInfo(!info)}><Info className="size-4" aria-hidden /></button>
      {state.start && (state.busy
        ? <button type="button" className="ui-button ui-button-sm" onClick={state.cancel}><Square className="size-4" aria-hidden />Zastavit snímání</button>
        : <button type="button" className="ui-button ui-button-sm ui-button-primary" onClick={() => state.start?.()}><Camera className="size-4" aria-hidden />Pořídit náhledy</button>)}
    </div>
    {info && <div className="rounded border border-border bg-muted p-3 text-xs leading-5" data-display-info="">
      <p>AXO dočasně přesune vybranou kartu do samostatného okna, postupně změní jeho šířku a vrátí kartu zpět. Zavřením okna náhledu zavřete i původní kartu.
        Během snímání nepřepínejte okna. Pokud Chrome požádá o potvrzení, použijte na dané kartě ikonu AXO.</p>
      <p className="mt-1">AXO skládá celou stránku po částech v desktopovém Chromu. Vnořené posuvné oblasti zachytí jen v aktuálním stavu.
        Dlouhou stránku složí ve snížené ostrosti (nejvýše 120 částí na šířku). Když okno nemůže mít požadovanou šířku, AXO dočasně upraví přiblížení karty
        a po snímání vrátí původní. Selhání jedné šířky nezastaví ostatní. Dotyk, mobilní prohlížeč ani nové načtení stránky se nesimulují.</p>
    </div>}
    {!state.start && <p className="text-xs">Náhledy vyžadují aktuální analýzu otevřené karty v nativním AXO.</p>}
    <div className="device-row">
      {devices.map(({ label, Icon, requested }, index) => {
        const frame = state.frames.find(f => f.requested === requested)
        const reason = failure(requested)
        const status = frame ? 'Nasnímáno' : state.busy && !reason ? 'Probíhá' : reason ? 'Selhalo' : 'Zatím nenasnímáno'
        return <section key={requested} className="device" data-device={requested} aria-label={`${label} ${requested} px`}>
          <header className="flex flex-wrap items-center gap-x-1">
            <span className="flex items-center gap-1 whitespace-nowrap"><Icon className="size-4" aria-hidden /><h3 className="font-semibold">{label}</h3><span className="font-mono text-xs text-muted-foreground">{requested} px</span></span>
            <span className="ms-auto flex">
              <button type="button" className="icon-button" disabled={!frame} aria-label={'Zvětšit ' + label} title="Zvětšit" onClick={() => setZoomed(index)}><ZoomIn className="size-4" aria-hidden /></button>
              <button type="button" className="icon-button" disabled={!frame} aria-label={'Stáhnout ' + label} title="Stáhnout PNG"
                onClick={() => frame && downloadImage(frame.file, `axo-${label.toLowerCase()}-${requested}.png`)}><Download className="size-4" aria-hidden /></button>
              <button type="button" className="icon-button" disabled={!state.start || state.busy} aria-label={'Nasnímat znovu ' + label} title="Nasnímat tuto šířku znovu"
                onClick={() => state.start?.([requested])}><RotateCw className="size-4" aria-hidden /></button>
            </span>
          </header>
          <p className="text-xs text-muted-foreground" data-device-status={status}>{status}{frame && frame.zoom && frame.zoom !== 1 ? ` · přiblížení karty ${Math.round(frame.zoom * 100)} %` : ''}
            {frame ? ` · stránka ${frame.layout.content} × ${frame.pageHeight} CSS px` + (frame.layout.content > frame.layout.width ? ' · obsah přesahuje šířku' : '') : ''}</p>
          {frame ? <DeviceFrame frame={frame} label={label} sync={sync} onScroll={follow}
            register={element => { if (element) screens.current.set(requested, element); else screens.current.delete(requested) }} />
            : <div className="device-screen device-empty" style={{ aspectRatio: requested === 1440 ? '16 / 10' : requested === 768 ? '3 / 4' : '9 / 19' }}>
              {reason ? <span className="space-y-1 p-3 text-center"><b className="block">Snímek této šířky se nepodařilo pořídit.</b><span className="block text-xs" data-render-failure={requested}>{reason}</span></span>
                : <span className="text-muted-foreground">{state.busy ? 'Čeká na snímek…' : 'Zatím nenasnímáno'}</span>}</div>}
        </section>
      })}
    </div>
    <p className="text-xs text-muted-foreground">Meta viewport · <span className="font-mono">{diagnostics?.viewport || 'Neuveden'}</span>
      {diagnostics?.layout && ` · při analýze šířka ${diagnostics.layout.width} CSS px, obsah ${diagnostics.layout.content} CSS px`} · Náhledy patří k této analýze a relaci; AXO je neukládá.</p>
    {zoomed !== undefined && <Zoom state={state} index={zoomed} onIndex={setZoomed} onClose={() => setZoomed(undefined)} />}
  </div>
}

function Zoom({ state, index, onIndex, onClose }: { state: State; index: number; onIndex: (i: number) => void; onClose: () => void }) {
  const [actual, setActual] = useState(false)
  const { label, requested } = devices[index]
  const frame = state.frames.find(f => f.requested === requested)
  const url = useObjectUrl(frame?.file)
  return <dialog ref={d => { if (d && !d.open) d.showModal() }} onClose={onClose} aria-label={`Náhled · ${label}`}
    className="m-auto w-[94vw] max-w-none rounded-lg bg-card p-3 backdrop:bg-black/60">
    <div className="mb-3 flex flex-wrap items-center gap-3">
      <span className="segmented" role="group" aria-label="Zařízení">{devices.map((d, i) => <button key={d.requested} type="button" aria-pressed={i === index}
        disabled={!state.frames.some(f => f.requested === d.requested)} onClick={() => onIndex(i)}>{d.label} · {d.requested} px</button>)}</span>
      <span className="ms-auto flex gap-2">
        <button type="button" className="ui-button ui-button-sm" onClick={() => setActual(!actual)}>{actual ? 'Přizpůsobit' : 'Skutečná velikost'}</button>
        {frame && <button type="button" className="ui-button ui-button-sm" onClick={() => downloadImage(frame.file, `axo-${label.toLowerCase()}-${requested}.png`)}><Download className="size-4" aria-hidden />Stáhnout</button>}
        <button type="button" className="ui-button ui-button-sm ui-button-primary" onClick={onClose}>Zavřít</button>
      </span>
    </div>
    <div tabIndex={0} role="region" aria-label="Posun náhledu" className="max-h-[76dvh] overflow-auto overscroll-contain rounded bg-muted">
      {url && frame ? <img className="mx-auto max-w-none" style={actual ? undefined : { width: Math.min(100, 100 * frame.layout.content / frame.layout.width) + '%' }} alt={label} src={url} />
        : <p className="p-6 text-center">Tato šířka není nasnímána.</p>}
    </div>
  </dialog>
}

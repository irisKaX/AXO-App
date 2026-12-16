import { useEffect, useRef, useState } from 'react'
import { defaultWidths, renderWidths, type ResponsiveRender } from '../../core/bridge/responsive'
import type { BridgePort } from '../../core/bridge/bridge'
import { Monitor, Smartphone, Tablet } from 'lucide-react'
import type { Diagnostics } from '../../core/collector/diagnostics'
import type { Finding } from './rules'
import { checks } from './Check'

const devices = [
  { label: 'Desktop', Icon: Monitor, requested: defaultWidths[0] },
  { label: 'Tablet', Icon: Tablet, requested: defaultWidths[1] },
  { label: 'Mobil', Icon: Smartphone, requested: defaultWidths[2] },
]

type Render = ResponsiveRender
// `failed`: the width that did not complete and why; the widths captured before it stay (#86 F4).
type State = { frames: Render[]; at?: number; busy: boolean; message?: string; failed?: { requested: number; reason: string }
  start?: () => void; cancel?: () => void }

// Keep screenshots in this view only. Losing the port, document, grant or current
// selection cancels the service and removes its evidence even on same-URL reload.
export function useResponsive(port?: BridgePort, capture?: string): State {
  const [result, setResult] = useState<State & { capture: string }>()
  const operation = useRef<AbortController | null>(null)
  useEffect(() => () => {
    operation.current?.abort()
    operation.current = null
    setResult(undefined)
  }, [port,capture])
  if (!port || !capture) return { frames:[], busy:false, message:'Náhledy vyžadují aktuální analýzu otevřené karty v nativním AXO.' }
  const state = result?.capture === capture ? result : { frames:[], busy:false }
  const start = () => {
    if (operation.current) return
    const controller = new AbortController()
    operation.current = controller
    const active = () => operation.current === controller
    const done: Render[] = []
    const progress = (message: string) => {
      if (active()) setResult({ capture, frames:[...done], busy:true, message })
    }
    progress('Příprava snímání…')
    void renderWidths(port,defaultWidths,controller.signal,progress,render => { done.push(render) }).then(frames => {
      if (active()) setResult({ capture, frames, busy:false, at:frames.at(-1)?.capturedAt, message:'Snímání dokončeno' })
    }, error => {
      const reason = error instanceof Error ? error.message : 'Snímání se nezdařilo.'
      const requested = defaultWidths[done.length]
      if (active()) setResult({ capture, frames:[...done], busy:false, at:done.at(-1)?.capturedAt, message:reason,
        ...(requested && { failed:{ requested, reason } }) })
    }).finally(() => { if (active()) operation.current = null })
  }
  return { ...state, start, cancel:() => operation.current?.abort() }
}

// #86 F3/F4: horizontal overflow is measured on each real render (scrollWidth vs clientWidth of the root).
// Before capture the checks are not run; a failed width keeps its reason, the others their measurement.
export function renderFindings({ frames, failed, busy, message }: State): Finding[] {
  return devices.map(({ label, requested }) => {
    const frame = frames.find(r => r.requested === requested)
    const layout = frame?.layout
    const overflow = layout && layout.content > layout.width
    const exact = frame && frame.viewportWidth === requested
    const base = { category: 'Responzivní náhledy', section: 'responsive' as const, title: 'Vodorovný přesah · ' + label + ' · ' + requested + ' px',
      subject: 'render:' + requested }
    if (!frame) {
      const error = failed?.requested === requested
      const pending = busy || (failed && requested > failed.requested) || (!failed && message === 'Snímání dokončeno')
      return { ...base, status: 'Neověřeno', basis: error || pending ? undefined : 'notRun',
        evidence: error ? 'Snímek se nezdařil.' : pending ? 'Snímek nevznikl.' : 'Snímání nebylo spuštěno.',
        reason: error ? failed.reason : pending ? 'Snímání skončilo dříve.' : 'Přesah se měří na skutečném snímku v dané šířce.',
        advice: error || pending ? 'Zkuste snímání znovu, nejlépe na ustálené stránce.' : 'Spusťte snímání ve třech šířkách.' }
    }
    return { ...base,
      status: overflow ? 'Varování' : exact && layout?.width ? 'V pořádku' : 'Neověřeno',
      evidence: 'Obsah / dostupná šířka · ' + layout!.content + ' / ' + layout!.width + ' CSS px',
      reason: overflow ? 'Obsah přesahuje dostupnou šířku.' : !exact ? 'Okno dosáhlo jen ' + frame.viewportWidth + ' CSS px.' : 'Obsah se vejde do šířky.',
      advice: overflow ? 'Projděte široké prvky a zkontrolujte vodorovné posouvání.' : !exact ? 'Zvětšete okno nebo použijte větší displej.' : 'Ověřte rozložení také na zařízení.' }
  })
}

function Screen({ frame, label }: { frame: Render; label: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [zoom, setZoom] = useState(false)
  const [png, setPng] = useState<string>()
  useEffect(() => {
    const url = URL.createObjectURL(frame.file)
    setPng(url)
    return () => URL.revokeObjectURL(url)
  },[frame.file])
  const dimensions = frame.viewportWidth + ' × ' + frame.viewportHeight + ' CSS px'
  const title = label + ' · ' + dimensions
  const content = frame.layout.content
  const pageSize = content + ' × ' + frame.pageHeight + ' CSS px'
  const fit = { width: (100 * content / frame.layout.width) + '%' }
  return <>
    <div role="region" tabIndex={0} aria-label={'Posouvat stránku · ' + title}
      className="mx-auto max-h-[28rem] w-full overflow-auto overscroll-contain rounded-lg border-4 border-primary bg-card focus-visible:outline-2"
      style={{ aspectRatio: frame.layout.width + ' / ' + frame.viewportHeight }}>
      <img className="block h-auto max-w-none" style={fit} alt={'Celá stránka · ' + title} src={png} />
    </div>
    <details className="text-xs"><summary className="cursor-pointer">Technické rozměry</summary>
      <p>Okno · {dimensions}<br />Stránka · {pageSize}<br />{new Date(frame.capturedAt).toLocaleTimeString('cs')}</p></details>
    <button disabled={!png} className="ui-button w-full" aria-label={'Zvětšit ' + title}
      onClick={() => { setZoom(false); dialog.current?.showModal() }}>Zvětšit</button>
    <dialog ref={dialog} className="m-auto w-[94vw] max-w-none rounded-lg bg-card p-3 backdrop:bg-black/50" aria-label={title}>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <strong className="mr-auto">{title}</strong>
        <button className="ui-button" onClick={() => setZoom(!zoom)}>{zoom ? 'Přizpůsobit' : 'Skutečná velikost'}</button>
        <button className="ui-button" onClick={() => dialog.current?.close()}>Zavřít</button>
      </div>
      <div tabIndex={0} role="region" aria-label="Posun náhledu" className="max-h-[70dvh] overflow-auto overscroll-contain">
        <img className="mx-auto max-w-none" style={zoom ? undefined : fit} alt={title} src={png} />
      </div>
    </dialog>
  </>
}

export function Responsive({ diagnostics, state, findings = [] }: { diagnostics?: Diagnostics; state: State; findings?: Finding[] }) {
  const layout = diagnostics?.layout
  return <>
    <div><p><b>Meta viewport</b> · {diagnostics?.viewport || 'Nedoložen'}</p>{checks(findings,'viewport')}</div>
    {checks(findings,'snapshot-layout')}
    {layout && <details className="text-xs"><summary className="cursor-pointer">Rozměry snímku</summary>
      <p>Okno snímku {layout.width} CSS px · šířka obsahu {layout.content} CSS px. Mobilní přesah se měří na náhledech níže.</p></details>}
    {state.start && <div className="space-y-2">
      <p>AXO dočasně přesune vybranou kartu do samostatného okna, postupně změní jeho šířku a vrátí kartu zpět.
        Zavřením okna náhledu zavřete i původní kartu. Během snímání nepřepínejte okna. Pokud Chrome požádá o potvrzení, použijte na dané kartě ikonu AXO.</p>
      {state.busy ? <button className="ui-button" onClick={state.cancel}>Zastavit snímání</button>
        : <button className="ui-button" onClick={state.start}>Nasnímat celé stránky ve třech šířkách</button>}
    </div>}
    <p>Každý náhled můžete samostatně posouvat kolečkem, tahem nebo šipkami. Zvětšení otevře detail.</p>
    <p role="status">{state.message}{state.at && ' · ' + new Date(state.at).toLocaleString('cs')}</p>
    <div className="grid gap-3 sm:grid-cols-3">
      {devices.map(({ label, Icon, requested }) => {
        const frame = state.frames.find(f => f.requested === requested)
        return <div key={label} className="space-y-3 rounded-lg bg-muted p-3">
          <h3 className="flex items-center gap-2 font-semibold"><Icon aria-hidden size={20} strokeWidth={1.5} />{label} · {requested} px</h3>
          {checks(findings,'render:' + requested)}
          {frame ? <Screen label={label} frame={frame} />
            : <p>{state.busy ? 'Čeká na snímek…' : state.failed?.requested === requested ? 'Snímek se nezdařil.' : 'Zatím nenasnímáno.'}</p>}
        </div>
      })}
    </div>
    <p className="text-xs text-muted-foreground">AXO skládá celou stránku po částech v desktopovém Chromu.
      Vnořené posuvné oblasti zachytí jen v aktuálním stavu. Plovoucí prvky se mohou překrývat nebo opakovat.
      Limit pro jednu šířku je 36 částí, 16 384 px na stranu a 32 milionů pixelů. Snímání trvá nejvýše dvě minuty.
      U měnících se nebo příliš dlouhých stránek nemusí být náhled dostupný.
      Dotyk, mobilní prohlížeč ani nové načtení stránky se nesimulují.</p>
  </>
}

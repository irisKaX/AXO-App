import { useEffect, useRef, useState } from 'react'
import { defaultWidths, renderWidths, type ResponsiveFailure, type ResponsiveRender } from '../../core/bridge/responsive'
import type { BridgePort } from '../../core/bridge/bridge'
import { Monitor, Smartphone, Tablet } from 'lucide-react'
import type { Diagnostics } from '../../core/collector/diagnostics'
import type { Finding } from './rules'
import { Mark, Verdict } from './ProfileCard'

export const devices = [
  { label: 'Desktop', Icon: Monitor, requested: defaultWidths[0] },
  { label: 'Tablet', Icon: Tablet, requested: defaultWidths[1] },
  { label: 'Mobil', Icon: Smartphone, requested: defaultWidths[2] },
]

type Render = ResponsiveRender
/** `failed` (#86 F4): the width at which the whole run stopped; widths captured before it are kept in `frames`.
 * `failures` (#86): widths that failed on their own while the run continued with the next width. */
export type State = { frames: Render[]; failures?: ResponsiveFailure[]; at?: number; busy: boolean; message?: string; failed?: number; start?: (widths?: readonly number[]) => void; cancel?: () => void }

export const idle: State = { frames:[], busy:false, message:'Náhledy vyžadují aktuální analýzu otevřené karty v nativním AXO.' }

// #94 I11: one session state for Preflight and Page Inspector, held by the app in memory only, never stored.
// Losing the port, document, grant or current selection (a new `capture` key) cancels the service and removes its
// evidence even on same-URL reload.
export function useResponsive(port?: BridgePort, capture?: string): State {
  const [result, setResult] = useState<State & { capture: string }>()
  const operation = useRef<AbortController | null>(null)
  useEffect(() => () => {
    operation.current?.abort()
    operation.current = null
    setResult(undefined)
  }, [port,capture])
  if (!port || !capture) return idle
  const state: State = result?.capture === capture ? result : { frames:[], busy:false }
  // #94 I11 Basic UI: `widths` retries chosen widths; the other widths' renders and failures are kept.
  const start = (widths: readonly number[] = defaultWidths) => {
    if (operation.current) return
    const partial = widths.length < defaultWidths.length
    const keptFrames = partial ? state.frames.filter(f => !widths.includes(f.requested)) : []
    const keptFailures = partial ? (state.failures ?? []).filter(f => !widths.includes(f.requested)) : []
    const order = (list: Render[]) => list.sort((a, b) => defaultWidths.indexOf(a.requested as never) - defaultWidths.indexOf(b.requested as never))
    const controller = new AbortController()
    operation.current = controller
    const active = () => operation.current === controller
    // #86 F4: completed widths stay available when a later width fails or the capture is stopped.
    const done: Render[] = [...keptFrames]
    const failures: ResponsiveFailure[] = [...keptFailures]
    let status = 'Příprava snímání…'
    const progress = (message: string) => {
      status = message
      if (active()) setResult({ capture, frames:order([...done]), failures:[...failures], busy:true, message })
    }
    progress(status)
    void renderWidths(port,widths,controller.signal,progress,render => {
      done.push(render)
      progress(status)
    }, failure => {
      failures.push(failure)
      progress(status)
    }).then(rendered => {
      const frames = order([...keptFrames, ...rendered])
      if (active()) setResult({ capture, frames, failures, busy:false, at:Math.max(0, ...frames.map(f => f.capturedAt)) || undefined,
        message:'Snímání dokončeno' + (failures.length ? ' · nepodařilo se ' + failures.length + ' z ' + defaultWidths.length + ' šířek' : '') })
    }, error => {
      // A stop by the user is not a failure: the widths not captured stay not started.
      const stopped = controller.signal.aborted
      // #94 I11 review: a return of the tab that was not confirmed after the stop is said, never covered by "zastaveno".
      const warning = stopped && !(error instanceof DOMException && error.name === 'AbortError') && error instanceof Error ? ' ' + error.message : ''
      if (active()) setResult({ capture, frames:order([...done]), failures, busy:false, at:done.at(-1)?.capturedAt,
        ...(stopped ? {} : { failed:widths.find(w => !done.some(f => f.requested === w) && !failures.some(f => f.requested === w)) }),
        message:stopped ? 'Snímání zastaveno' + (done.length ? ', dokončené šířky zůstávají.' : '.') + warning :
          error instanceof Error ? error.message : 'Snímání se nezdařilo.' })
    }).finally(() => { if (active()) operation.current = null })
  }
  return { ...state, start, cancel:() => operation.current?.abort() }
}

/**
 * One horizontal overflow check per width, measured on the real render (#86 F3/F4). Before capture a width is
 * `notRun`, not unverified; after a failure the failed width says why and later widths were not started.
 */
export function renderFindings({ frames, failures = [], busy, failed, message }: State): Finding[] {
  return devices.map(({ label, requested }) => {
    const frame = frames.find(r => r.requested === requested)
    const base = { category: 'Responzivní náhledy', section: 'responsive' as const, title: label + ' · ' + requested + ' px', subject: 'render:' + requested }
    const own = failures.find(f => f.requested === requested)
    if (own) return { ...base, status: 'Neověřeno', evidence: own.message,
      reason: 'Snímání této šířky selhalo, přesah nelze změřit. Ostatní šířky pokračovaly.', advice: 'Po ustálení stránky spusťte snímání znovu.' }
    if (!frame) {
      const failedHere = !busy && failed === requested
      return { ...base, status: 'Neověřeno', ...(failedHere ? {} : { basis: 'notRun' as const }),
        evidence: failedHere ? message || 'Snímání se nezdařilo.' : busy ? 'Čeká na snímek.'
          : failed !== undefined && requested !== failed ? 'Nespuštěno po selhání předchozí šířky.' : 'Snímání nespuštěno.',
        reason: failedHere ? 'Snímání této šířky selhalo, přesah nelze změřit.' : 'Přesah se měří při snímání ve třech šířkách.',
        advice: failedHere ? 'Po ustálení stránky zkuste snímání znovu.' : 'Spusťte snímání celé stránky.' }
    }
    const { layout } = frame
    const overflow = layout.content > layout.width
    const exact = frame.viewportWidth === requested
    const zoom = frame.zoom && frame.zoom !== 1 ? ' Šířka dosažena přiblížením karty na ' + Math.round(frame.zoom * 100) + ' %, protože okno nemohlo mít ' + requested + ' px.' : ''
    return { ...base,
      status: overflow ? 'Varování' : exact && layout.width ? 'V pořádku' : 'Neověřeno',
      evidence: 'Obsah / šířka zobrazení · ' + layout.content + ' / ' + layout.width + ' CSS px',
      reason: (overflow ? 'Obsah přesahuje šířku zobrazení, stránka se vodorovně posouvá.' : !exact ? 'Zobrazení dosáhlo jen ' + frame.viewportWidth + ' CSS px, požadovaná šířka není doložena.' : 'Měřeno na skutečném vykreslení v této šířce.') + zoom,
      advice: overflow ? 'Projděte široké prvky a zkontrolujte vodorovné posouvání.' : !exact ? 'Zvětšete okno nebo použijte širší displej.' : 'Ověřte rozložení také na zařízení.',
    }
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
    {/* #94 Iris: the same preview height for every width; the page keeps its proportions and scrolls inside. */}
    <div role="region" tabIndex={0} aria-label={'Posouvat stránku · ' + title}
      className="render-preview w-full overflow-auto overscroll-contain rounded-lg border-4 border-primary bg-card focus-visible:outline-2">
      <img className="block h-auto max-w-none" style={fit} alt={'Celá stránka · ' + title} src={png} />
    </div>
    <p className="text-xs font-medium" data-render-measure={frame.requested}>{content > frame.layout.width ? 'Vodorovný přesah' : 'Bez vodorovného přesahu'}</p>
    <div className="mt-auto space-y-2">
      <details className="text-xs"><summary className="cursor-pointer">Technické rozměry</summary>
        <p>Zobrazení · {dimensions}<br />Stránka · {pageSize}<br />{frame.zoom && frame.zoom !== 1 && <>Přiblížení karty · {Math.round(frame.zoom * 100)} %<br /></>}{new Date(frame.capturedAt).toLocaleTimeString('cs')}</p></details>
      <button disabled={!png} className="ui-button w-full" aria-label={'Zvětšit ' + title}
        onClick={() => { setZoom(false); dialog.current?.showModal() }}>Zvětšit</button>
    </div>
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

/** #94 I11: Page Inspector and Preflight give the same reason for a width without a render. */
function FrameMissing({ state, requested }: { state: State; requested: number }) {
  const reason = state.failures?.find(f => f.requested === requested)?.message ??
    (!state.busy && state.failed === requested ? state.message : undefined)
  if (state.busy && !reason) return <p className="render-preview render-empty">Čeká na snímek…</p>
  if (reason === undefined) return <p className="render-preview render-empty">Zatím nenasnímáno</p>
  return <div className="render-preview render-empty space-y-1"><p>Snímek této šířky se nepodařilo pořídit.</p>
    <p className="text-xs" data-render-failure={requested}>{reason}</p></div>
}

export function Responsive({ diagnostics, state }: { diagnostics?: Diagnostics; state: State }) {
  const layout = diagnostics?.layout
  return <>
    <div>
      <p className="flex flex-wrap items-center gap-2"><b>Meta viewport</b><Mark subject="viewport" /><span>{diagnostics?.viewport || 'Neuveden'}</span></p>
      <Verdict subject="viewport" label="Viewport" value={diagnostics?.viewport} />
      <details className="text-xs"><summary className="cursor-pointer">Rozměry snímku</summary>
        <p>{layout ? 'Zachycená šířka ' + layout.width + ' CSS px · šířka obsahu ' + layout.content + ' CSS px'
          : 'Šířka rozložení není v tomto snímku doložena.'}</p></details>
      <Verdict subject="snapshot" />
    </div>
    {/* #94 Iris: a short default state with one safety note; how the capture works is in the detail below. */}
    {state.start && <div className="flex flex-wrap items-center gap-3">
      {state.busy ? <button className="ui-button" onClick={state.cancel}>Zastavit snímání</button>
        : <button className="ui-button" onClick={() => state.start?.()}>Nasnímat celé stránky ve třech šířkách</button>}
      <p className="min-w-0 flex-1 text-xs" data-render-note="">Během snímání AXO přesune kartu do samostatného okna a pak ji vrátí. Nepřepínejte okna a okno náhledu nezavírejte.</p>
    </div>}
    <p role="status">{state.message}{state.at && ' · ' + new Date(state.at).toLocaleString('cs')}</p>
    <div className="grid items-stretch gap-3 sm:grid-cols-3">
      {devices.map(({ label, Icon, requested }) => {
        const frame = state.frames.find(f => f.requested === requested)
        // #94 Iris: before a capture the width only says it is not captured yet; its state is not repeated.
        const waiting = !frame && !state.failures?.some(f => f.requested === requested) && (state.busy || state.failed === undefined)
        return <div key={label} className="flex flex-col gap-3 rounded-lg bg-muted p-3">
          <h3 className="flex flex-wrap items-center gap-2 font-semibold"><Icon aria-hidden size={20} strokeWidth={1.5} />{label} · {requested} px{!waiting && <Mark subject={'render:' + requested} />}</h3>
          {frame ? <Screen label={label} frame={frame} />
            : <FrameMissing state={state} requested={requested} />}
          {!waiting && <Verdict subject={'render:' + requested} label={label + ' · ' + requested + ' px'} />}
        </div>
      })}
    </div>
    <details className="text-xs text-muted-foreground" data-render-help=""><summary className="cursor-pointer">Jak snímání probíhá</summary>
    <p className="pt-1">AXO dočasně přesune vybranou kartu do samostatného okna, postupně změní jeho šířku a vrátí kartu zpět.
      Zavřením okna náhledu zavřete i původní kartu. Pokud Chrome požádá o potvrzení, použijte na dané kartě ikonu AXO.
      Každý náhled můžete samostatně posouvat kolečkem, tahem nebo šipkami; Zvětšit otevře detail.
      AXO skládá celou stránku po částech v desktopovém Chromu.
      Vnořené posuvné oblasti zachytí jen v aktuálním stavu. Plovoucí prvky se mohou překrývat nebo opakovat.
      Dlouhou stránku AXO složí ve snížené ostrosti (nejvýše 120 částí na šířku). Snímání trvá nejvýše pět minut.
      Když okno nemůže mít požadovanou šířku (např. 1440 px na menší obrazovce), AXO dočasně upraví přiblížení této karty
      a po snímání vrátí původní. Selhání jedné šířky nezastaví ostatní.
      Dotyk, mobilní prohlížeč ani nové načtení stránky se nesimulují.
      „Bez vodorovného přesahu“ znamená jen, že obsah nepřesahuje šířku zobrazení; vizuální správnost rozložení neověřuje.</p></details>
  </>
}

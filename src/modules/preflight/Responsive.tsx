import { useRef, useState } from 'react'
import { Monitor, Smartphone, Tablet } from 'lucide-react'
import type { Diagnostics } from '../../core/collector/diagnostics'
import type { Finding } from './rules'

const devices = [
  { label: 'Desktop', Icon: Monitor, requested: 1440 },
  { label: 'Tablet', Icon: Tablet, requested: 768 },
  { label: 'Mobil', Icon: Smartphone, requested: 390 },
]

type Render = { requested: number; viewportWidth: number; viewportHeight: number; png: string; layout: { width: number; content: number } }
type State = { frames: Render[]; at?: number; busy: boolean; message?: string; start?: () => void; cancel?: () => void }

export function renderFindings({ frames }: State): Finding[] {
  return devices.map(({ label, requested }) => {
    const frame = frames.find(r => r.requested === requested)
    const layout = frame?.layout
    const overflow = layout && layout.content > layout.width
    const exact = frame && frame.viewportWidth === requested
    return {
      category: 'Responzivní náhledy', section: 'responsive', title: label + ' · ' + requested + ' px',
      status: overflow ? 'Varování' : exact && layout?.width ? 'V pořádku' : 'Neověřeno',
      evidence: layout ? 'Obsah / dostupná šířka · ' + layout.content + ' / ' + layout.width + ' CSS px' : 'Chybí samostatný render.',
      reason: overflow ? 'Obsah přesahuje dostupnou šířku.' : !exact ? 'Požadovaná šířka není doložena.' : 'Kontrola měří vodorovný přesah.',
      advice: overflow ? 'Projděte široké prvky a zkontrolujte vodorovné posouvání.' : 'Ověřte rozložení také na zařízení.',
    }
  })
}

function Screen({ frame, label }: { frame: Render; label: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [zoom, setZoom] = useState(false)
  const dimensions = frame.viewportWidth + ' × ' + frame.viewportHeight + ' CSS px'
  const title = label + ' · ' + dimensions
  return <>
    <button className="grid w-full cursor-zoom-in justify-items-center gap-2" aria-label={'Zvětšit ' + title}
      onClick={() => { setZoom(false); dialog.current?.showModal() }}>
      <img className="max-h-60 rounded-lg border-4 border-primary" alt={title} src={frame.png} />
      <span className="underline">{dimensions} · Zvětšit</span>
    </button>
    <dialog ref={dialog} className="m-auto w-[94vw] max-w-none rounded-lg bg-card p-3 backdrop:bg-black/50" aria-label={title}>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <strong className="mr-auto">{title}</strong>
        <button className="ui-button" onClick={() => setZoom(!zoom)}>{zoom ? 'Přizpůsobit' : 'Skutečná velikost'}</button>
        <button className="ui-button" onClick={() => dialog.current?.close()}>Zavřít</button>
      </div>
      <div tabIndex={0} role="region" aria-label="Posun náhledu" className="max-h-[70dvh] overflow-auto">
        <img className={zoom ? 'mx-auto max-w-none' : 'mx-auto max-h-[70dvh]'} alt={title} src={frame.png} />
      </div>
    </dialog>
  </>
}

export function Responsive({ diagnostics, state }: { diagnostics?: Diagnostics; state: State }) {
  const layout = diagnostics?.layout
  return <>
    <p>Viewport · {diagnostics?.viewport || 'Nedoložen'}</p>
    <p>{layout ? 'Zachycená šířka ' + layout.width + ' CSS px · šířka obsahu ' + layout.content + ' CSS px'
      : 'Šířka rozložení není v tomto snímku doložena.'}</p>
    {state.start && <div className="space-y-2">
      <p>AXO dočasně přesune vybranou kartu do samostatného okna, postupně změní jeho šířku a vrátí kartu zpět.
        Během snímání nepřepínejte ani nezavírejte okna. Pokud Chrome požádá o potvrzení, použijte na dané kartě ikonu AXO.</p>
      {state.busy ? <button className="ui-button" onClick={state.cancel}>Zastavit snímání</button>
        : <button className="ui-button" onClick={state.start}>Pořídit tři náhledy</button>}
    </div>}
    <p role="status">{state.message}{state.at && ' · ' + new Date(state.at).toLocaleString('cs')}</p>
    <div className="grid gap-3 sm:grid-cols-3">
      {devices.map(({ label, Icon, requested }) => {
        const frame = state.frames.find(f => f.requested === requested)
        return <div key={label} className="space-y-3 rounded-lg bg-muted p-3">
          <h3 className="flex items-center gap-2 font-semibold"><Icon aria-hidden size={20} strokeWidth={1.5} />{label} · {requested} px</h3>
          {frame ? <>
            <Screen label={label} frame={frame} />
            {frame.viewportWidth !== requested && <p>Okno nedosáhlo požadované šířky.</p>}
          </> : <p>{state.busy ? 'Čeká na snímek…' : 'Samostatný náhled nedostupný'}</p>}
        </div>
      })}
    </div>
    <p className="text-xs text-muted-foreground">Náhled zachycuje viditelnou část stránky v desktopovém Chromu po změně šířky.
      Dotyk, mobilní prohlížeč ani nové načtení stránky se nesimulují.</p>
  </>
}

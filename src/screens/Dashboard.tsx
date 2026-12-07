import { useRef, useState, type PointerEvent } from 'react'
import { Widget } from '../components/Widget'
import { WidgetToolButton } from '../components/WidgetToolButton'

const catalog = {
  metadata: 'Metadata',
  og: 'Open Graph',
  headings: 'Nadpisy',
  links: 'Odkazy',
  jsonLd: 'Strukturovaná data',
  webImages: 'Obrázky z webu',
  converter: 'Konvertor',
  screenshot: 'Screenshot',
  editor: 'Úpravy obrázků',
  qr: 'QR generátor',
  search: 'Hledání',
} as const

type ToolId = keyof typeof catalog
type Assignment = ToolId | null

const positions = ['Widget 02', 'Widget 03', 'Widget 04', 'Widget 05', 'Widget 06']
const defaultLayout: Assignment[] = positions.map(() => null)
const storageKey = 'axo.dashboard.layout.v1'
const iconButton = 'grid size-6 shrink-0 place-items-center rounded-md text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950'

function readLayout(): Assignment[] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(storageKey) ?? 'null')
    if (Array.isArray(saved) && saved.length === positions.length) {
      return Array.from(saved, (value) => typeof value === 'string' && Object.hasOwn(catalog, value) ? value as ToolId : null)
    }
  } catch {
    // A blocked or invalid stored layout falls back to empty positions.
  }
  return defaultLayout
}

function Icon({ path }: { path: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={path} />
    </svg>
  )
}

export function Dashboard() {
  const [layout, setLayout] = useState(readLayout)
  const [editing, setEditing] = useState(false)
  const [moving, setMoving] = useState<number | null>(null)
  const [drag, setDrag] = useState<{ from: number; over: number }>()
  const [catalogPosition, setCatalogPosition] = useState<number | null>(null)
  const [saveError, setSaveError] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const gesture = useRef<{ pointerId: number; from: number; x: number; y: number; moved: boolean } | null>(null)
  const ignoreClick = useRef(false)
  const modeLabel = editing ? 'Uložit rozložení' : 'Upravit dashboard'

  function swap(from: number, to: number) {
    if (from === to) return
    setLayout((current) => current.map((tool, index) => {
      if (index === from) return current[to]
      if (index === to) return current[from]
      return tool
    }))
  }

  function selectMove(index: number) {
    if (moving === null) {
      setMoving(index)
    } else {
      swap(moving, index)
      setMoving(null)
    }
  }

  function startDrag(event: PointerEvent<HTMLButtonElement>, index: number) {
    if (event.button !== 0 || gesture.current) return
    event.currentTarget.setPointerCapture(event.pointerId)
    ignoreClick.current = false
    gesture.current = { pointerId: event.pointerId, from: index, x: event.clientX, y: event.clientY, moved: false }
  }

  function positionAt(event: PointerEvent<HTMLElement>) {
    const position = document.elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>('.widget-grid > [data-position]')?.dataset.position
    return position ? positions.indexOf(position) : -1
  }

  function moveDrag(event: PointerEvent<HTMLElement>) {
    const current = gesture.current
    if (!current || current.pointerId !== event.pointerId) return
    if (!current.moved) {
      if (Math.hypot(event.clientX - current.x, event.clientY - current.y) < 6) return
      current.moved = true
      setMoving(null)
    }
    const over = positionAt(event)
    setDrag((previous) => previous?.over === over ? previous : { from: current.from, over })
  }

  function finishDrag(event: PointerEvent<HTMLElement>) {
    const current = gesture.current
    if (!current || current.pointerId !== event.pointerId) return
    gesture.current = null
    if (current.moved) {
      ignoreClick.current = true
      const target = event.type === 'pointerup' ? positionAt(event) : -1
      if (target >= 0) swap(current.from, target)
    }
    setDrag(undefined)
  }

  function openCatalog(index: number) {
    setCatalogPosition(index)
    setMoving(null)
    dialog.current?.showModal()
  }

  function assign(tool: Assignment) {
    setLayout((current) => current.map((value, index) => index === catalogPosition ? tool : value))
    dialog.current?.close()
  }

  function toggleEditing() {
    if (editing) {
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(layout))
      } catch {
        setSaveError(true)
        return
      }
      setMoving(null)
      gesture.current = null
      setDrag(undefined)
      setSaveError(false)
    }
    setEditing(!editing)
  }

  return (
    <section className="dashboard" aria-label="Dashboard"
      onPointerMove={moveDrag} onPointerUp={finishDrag} onPointerCancel={finishDrag} onLostPointerCapture={finishDrag}>
      <button type="button" className={`${iconButton} dashboard-edit-control absolute end-0`}
        aria-label={modeLabel} title={modeLabel} onClick={toggleEditing}>
        <Icon path={editing ? 'm5 12 4 4L19 6' : 'M4 20l5-1L20 8l-4-4L5 15zM13 7l4 4'} />
      </button>
      {editing && (
        <button type="button" className={`${iconButton} dashboard-edit-control absolute end-7`}
          aria-label="Obnovit výchozí rozložení" title="Obnovit výchozí rozložení"
          onClick={() => { setLayout(defaultLayout); setMoving(null); setDrag(undefined) }}>
          <Icon path="M4 11a8 8 0 1 1 2 6M4 5v6h6" />
        </button>
      )}
      {saveError && <p role="alert" className="dashboard-edit-control absolute end-14 bg-neutral-50 text-xs">
        Rozložení se nepodařilo uložit.
      </p>}
      <div className="widget-grid">
        <Widget title="Widget 01" />
        {positions.map((position, index) => {
          const tool = layout[index]
          return (
            <Widget key={position} title={tool ? catalog[tool] : position} action={<WidgetToolButton />}
              data-position={position}
              data-move-source={moving === index || drag?.from === index ? '' : undefined}
              data-drop-target={drag?.over === index && drag.from !== index ? '' : undefined}>
              {editing && (
                <div className="absolute end-1 bottom-1 flex gap-1">
                  <button type="button" aria-pressed={moving === index}
                    className={`${iconButton} touch-none cursor-grab select-none active:cursor-grabbing aria-pressed:bg-neutral-200`}
                    aria-label={`Přesunout ${position}`} title={`Přesunout ${position}`}
                    onClick={(event) => { if (!ignoreClick.current || event.detail === 0) selectMove(index) }}
                    onPointerDown={(event) => startDrag(event, index)}>
                    <Icon path="M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01" />
                  </button>
                  <button type="button" className={iconButton}
                    aria-label={`Změnit nástroj pro ${position}`} title="Změnit nástroj" onClick={() => openCatalog(index)}>
                    <Icon path="M4 7h15m-4-4 4 4-4 4M20 17H5m4-4-4 4 4 4" />
                  </button>
                </div>
              )}
            </Widget>
          )
        })}
      </div>
      {editing && (
        <dialog ref={dialog} aria-labelledby="dashboard-catalog-title"
          className="m-auto max-h-[85dvh] w-[min(24rem,calc(100%-2rem))] overflow-auto rounded-lg border border-neutral-200 bg-white p-4 text-sm backdrop:bg-black/25">
          <h2 id="dashboard-catalog-title" className="mb-2 font-semibold">Změnit nástroj</h2>
          <div className="grid gap-1">
            <button type="button" className="nav-item justify-items-start aria-pressed:bg-neutral-200"
              aria-pressed={catalogPosition !== null && layout[catalogPosition] === null} onClick={() => assign(null)}>
              Prázdná pozice
            </button>
            {Object.entries(catalog).map(([id, label]) => (
              <button key={id} type="button" className="nav-item justify-items-start aria-pressed:bg-neutral-200"
                aria-pressed={catalogPosition !== null && layout[catalogPosition] === id}
                onClick={() => assign(id as ToolId)}>{label}</button>
            ))}
          </div>
          <button type="button" className="nav-item mt-3" onClick={() => dialog.current?.close()}>Zrušit</button>
        </dialog>
      )}
    </section>
  )
}

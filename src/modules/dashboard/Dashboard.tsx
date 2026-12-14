import { useRef, useState, type PointerEvent } from 'react'
import { Activity, Brain, Camera, FileImage, Gauge, Heading, Image, Link2, ListChecks, PencilLine, Pipette, QrCode,
  Radar, ScanEye, Search, Share2, Sparkles, Tags, Braces, type LucideIcon } from 'lucide-react'
import { linkTo, type AppPath } from '../../app/routes'
import { XRayLauncher } from '../xray/XRayLauncher'
import { nativeApp, type BrowserTab, type BridgeStatus } from '../../core/bridge/bridge'
import { readPreference, savePreference } from '../../core/data/preferences'
import type { SearchIndex } from '../../tools/search/siteSearch'
import { GlobalSearch, Office, searchIndexSummary, toolWidgets } from './DashboardPanels'
import { Widget } from './Widget'
import { WidgetToolButton } from './WidgetToolButton'

type DashboardWidget = { title: string; path?: AppPath; action?: string; detail?: string; about?: string }

const catalog = {
  webBrain: { title: 'Web Brain', path: '/tools/search', action: 'Otevřít lokální index' },
  xray: { title: 'X-Ray', detail: 'Inspekce prvků stránky' },
  radar: { title: 'Content Radar', detail: 'Kontrola problémů v obsahu' },
  impact: { title: 'Impact', detail: 'Dopady změn na webu' },
  intelligence: { title: 'SEO Intelligence', detail: 'Analýza výkonu ve vyhledávání' },
  preflight: { title: 'Preflight', path: '/preflight', action: 'Otevřít předpublikační kontrolu',
    about: 'Zkontroluje vybranou stránku před publikací: metadata, indexaci, nadpisy a vlastní pravidla.' },
  metadata: { title: 'Metadata', path: '/tools/seo/metadata' },
  og: { title: 'Open Graph', path: '/tools/seo/og' },
  headings: { title: 'Nadpisy', path: '/tools/seo/headings' },
  links: { title: 'Odkazy', path: '/tools/seo/links' },
  jsonLd: { title: 'Strukturovaná data', path: '/tools/seo/structured-data' },
  webImages: { title: 'Obrázky z webu', path: '/tools/images/web' },
  ...toolWidgets,
} satisfies Record<string, DashboardWidget>

type ToolId = keyof typeof catalog

// Each module keeps one icon and one colour wherever it appears on the Dashboard.
const looks: Record<ToolId, { icon: LucideIcon; tone: string }> = {
  webBrain: { icon: Brain, tone: '#5b3df5' },
  xray: { icon: ScanEye, tone: '#00a39a' },
  radar: { icon: Radar, tone: '#646a8a' },
  impact: { icon: Activity, tone: '#646a8a' },
  intelligence: { icon: Gauge, tone: '#646a8a' },
  preflight: { icon: ListChecks, tone: '#e0602b' },
  metadata: { icon: Tags, tone: '#5b3df5' },
  og: { icon: Share2, tone: '#2f6fe4' },
  headings: { icon: Heading, tone: '#5b3df5' },
  links: { icon: Link2, tone: '#2f6fe4' },
  jsonLd: { icon: Braces, tone: '#8a3ffc' },
  webImages: { icon: Image, tone: '#00a39a' },
  converter: { icon: FileImage, tone: '#00a39a' },
  screenshot: { icon: Camera, tone: '#2f6fe4' },
  editor: { icon: PencilLine, tone: '#e0602b' },
  qr: { icon: QrCode, tone: '#161a33' },
  search: { icon: Search, tone: '#5b3df5' },
  color: { icon: Pipette, tone: '#d6336c' },
}
type Assignment = ToolId | null

const positions = ['Widget 02', 'Widget 03', 'Widget 04', 'Widget 05', 'Widget 06', 'Widget 07']
const defaultLayout: Assignment[] = ['webBrain', 'xray', 'radar', 'impact', 'intelligence', 'preflight']
const storageKey = 'axo.dashboard.layout.v2'
const iconButton = 'grid size-7 shrink-0 place-items-center rounded-full bg-card text-muted-foreground shadow-sm ring-1 ring-border transition hover:bg-ink hover:text-white'

function readLayout(): Assignment[] {
  const saved = readPreference(storageKey)
  const legacy = Array.isArray(saved) && saved.length === positions.length
    ? saved : readPreference('axo.dashboard.layout.v1')
  if (!Array.isArray(legacy) || ![positions.length, positions.length - 1].includes(legacy.length)) return defaultLayout

  return defaultLayout.map((fallback, index) => {
    if (index >= legacy.length) return fallback
    const id: unknown = legacy[index]
    return typeof id === 'string' && Object.hasOwn(catalog, id) ? id as ToolId : null
  })
}

function Icon({ path }: { path: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={path} />
    </svg>
  )
}

export function Dashboard({ selectedTab, connection, searchIndex, onSearch }: {
  selectedTab?: BrowserTab
  connection: BridgeStatus
  searchIndex: SearchIndex
  onSearch: (query: string) => void
}) {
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
      if (!savePreference(storageKey, layout)) {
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
    <section className="dashboard" aria-label="Dashboard" data-editing={editing ? '' : undefined}
      onPointerMove={moveDrag} onPointerUp={finishDrag} onPointerCancel={finishDrag} onLostPointerCapture={finishDrag}>
      <button type="button" className={`${iconButton} dashboard-edit-control absolute end-0`}
        aria-label={modeLabel} title={modeLabel} onClick={toggleEditing}>
        <Icon path={editing ? 'm5 12 4 4L19 6' : 'M4 20l5-1L20 8l-4-4L5 15zM13 7l4 4'} />
      </button>
      {editing && (
        <button type="button" className={`${iconButton} dashboard-edit-control absolute end-9`}
          aria-label="Obnovit výchozí rozložení" title="Obnovit výchozí rozložení"
          onClick={() => { setLayout(defaultLayout); setMoving(null); setDrag(undefined) }}>
          <Icon path="M4 11a8 8 0 1 1 2 6M4 5v6h6" />
        </button>
      )}
      {saveError && <p role="alert" className="dashboard-edit-control absolute end-18 rounded-full bg-bad/10 px-3 py-1 text-xs text-bad">
        Rozložení se nepodařilo uložit.
      </p>}
      <div className="dashboard-top">
        <Office connection={connection} page={selectedTab} />
        <GlobalSearch onSearch={onSearch} />
      </div>
      <div className="widget-grid">
        {positions.map((position, index) => {
          const id = layout[index]
          const tool: DashboardWidget | undefined = id ? catalog[id] : undefined
          const action = tool?.path
            ? <WidgetToolButton href={linkTo(tool.path)}
                label={tool.action ?? `Otevřít ${tool.title}`} />
            : undefined
          const dormant = Boolean(tool?.detail) && (id !== 'xray' || !nativeApp)
          return (
            <Widget key={position} title={tool?.title ?? 'Prázdná pozice'} action={action}
              icon={id ? looks[id].icon : Sparkles} tone={id ? looks[id].tone : undefined}
              data-state={!id ? 'empty' : dormant ? 'dormant' : 'ready'}
              data-position={position}
              data-move-source={moving === index || drag?.from === index ? '' : undefined}
              data-drop-target={drag?.over === index && drag.from !== index ? '' : undefined}>
              {id === 'webBrain' && (
                <div className="dashboard-detail space-y-1">
                  <p aria-live="polite">{searchIndexSummary(searchIndex)}</p>
                  {searchIndex.status === 'available' && searchIndex.total > 0 && (
                    <span className="index-meter" aria-hidden="true">
                      <span style={{ inlineSize: `${Math.round(searchIndex.indexed / searchIndex.total * 100)}%` }} />
                    </span>
                  )}
                  <p>Rozšířený index je v přípravě.</p>
                </div>
              )}
              {id === 'xray' && nativeApp && <p className="dashboard-detail widget-about">Zvýrazní a popíše prvky přímo na vybrané stránce.</p>}
              {id === 'xray' && nativeApp && <XRayLauncher key={selectedTab?.id} tab={selectedTab} />}
              {tool?.about && <p className="dashboard-detail widget-about">{tool.about}</p>}
              {tool?.detail && (id !== 'xray' || !nativeApp) && (
                <div className="dashboard-detail space-y-1">
                  <p>{tool.detail}</p>
                  <p className="font-medium">{id === 'xray' ? 'Dostupné v nativním rozšíření' : 'V přípravě'}</p>
                </div>
              )}
              {editing && (
                <div className="absolute end-2 bottom-2 z-2 flex gap-1">
                  <button type="button" aria-pressed={moving === index}
                    className={`${iconButton} touch-none cursor-grab select-none active:cursor-grabbing aria-pressed:bg-signal aria-pressed:text-white`}
                    aria-label={`Přesunout ${position}`} title={`Přesunout ${position}`}
                    onClick={(event) => { if (!ignoreClick.current || event.detail === 0) selectMove(index) }}
                    onPointerDown={(event) => startDrag(event, index)}>
                    <Icon path="M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01" />
                  </button>
                  <button type="button" className={iconButton}
                    aria-label={`Změnit widget pro ${position}`} title="Změnit widget" onClick={() => openCatalog(index)}>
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
          className="m-auto max-h-[85dvh] w-[min(24rem,calc(100%-2rem))] overflow-auto rounded-2xl border border-border bg-card p-5 text-sm shadow-xl">
          <h2 id="dashboard-catalog-title" className="mb-3 text-lg font-extrabold tracking-tight">Změnit widget</h2>
          <div className="grid gap-1">
            <button type="button" className="nav-item catalog-option"
              aria-pressed={catalogPosition !== null && layout[catalogPosition] === null} onClick={() => assign(null)}>
              Prázdná pozice
            </button>
            {Object.entries(catalog).map(([id, { title }]) => (
              <button key={id} type="button" className="nav-item catalog-option"
                aria-pressed={catalogPosition !== null && layout[catalogPosition] === id}
                onClick={() => assign(id as ToolId)}>{(() => { const Glyph = looks[id as ToolId].icon
                  return <Glyph size={16} strokeWidth={1.75} aria-hidden="true" style={{ color: looks[id as ToolId].tone }} /> })()}{title}</button>
            ))}
          </div>
          <button type="button" className="nav-item mt-3" onClick={() => dialog.current?.close()}>Zrušit</button>
        </dialog>
      )}
    </section>
  )
}

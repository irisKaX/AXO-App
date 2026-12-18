import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { GripVertical, Maximize2, MoreHorizontal, Move, Plus, RotateCcw, Settings2, Trash2 } from 'lucide-react'
import { Screen } from '../../components/shell/Screen'
import { savePreference } from '../../core/data/preferences'
import { catalog, cells, defaults, fits, key, move, position, readLayout, type Tile } from './layout'
import { Fixed } from './Fixed'
import { Library } from './Library'
import { GlobalSearch } from './DashboardPanels'
import { Contents, type DashboardProps } from './Contents'
import './dashboard.css'

type Popup =
  | { kind: 'menu'; x: number; y: number; tile?: Tile }
  | { kind: 'library'; target?: Tile; cell?: number }
  | { kind: 'reset' }
const order = (a: Tile, b: Tile) => a.cell - b.cell

export function Dashboard(props: DashboardProps) {
  const [saved, save] = useState(readLayout)
  const [draft, edit] = useState<Tile[]>()
  const [popup, show] = useState<Popup>()
  const [moving, pick] = useState<Tile>()
  const [over, highlight] = useState<number>()
  const [error, warn] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const drag = useRef<{ x: number; y: number; started: boolean }>(undefined)
  const layout = draft ?? saved
  const editing = !!draft
  const close = () => show(undefined)
  function change(next?: Tile[]) {
    pick(undefined)
    highlight(undefined)
    edit(next)
    close()
    warn('')
  }
  function commit(next: Tile[]) {
    if (!savePreference(key, next)) {
      warn('Rozložení se nepodařilo uložit. Zkontrolujte úložiště prohlížeče.')
      close()
      return
    }
    save(next)
    change()
  }
  function select(from: Tile, cell: number) {
    const next = move(layout, from, cell)
    if (next) change(next.sort(order))
    else pick(moving === from ? undefined : from)
  }
  function menu(el: HTMLElement, tile?: Tile) {
    const rect = el.getBoundingClientRect()
    show({ kind: 'menu', x: rect.right - 230, y: rect.bottom + 4, tile })
  }
  useLayoutEffect(() => {
    const d = dialog.current
    if (!d || !popup) return
    d.showModal()
    if (popup.kind === 'menu') {
      d.style.left = Math.max(6, Math.min(innerWidth - d.offsetWidth - 6, popup.x)) + 'px'
      d.style.top = Math.max(6, Math.min(innerHeight - d.offsetHeight - 6, popup.y)) + 'px'
    }
    return () => d.close()
  }, [popup])

  function dropAt(e: PointerEvent<HTMLButtonElement>, t: Tile) {
    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-cell]')
    const cell = Number(target?.dataset.cell)
    return move(layout, t, cell) ? cell : undefined
  }
  function library(cell?: number, target?: Tile) {
    if (!editing) edit(saved)
    pick(undefined)
    show({ kind: 'library', cell, target })
  }
  const action = popup?.kind === 'menu' ? popup.tile : undefined
  const status = props.page.connection
  return (
    <Screen
      title="Dashboard"
      label="Přehled AXO"
      actions={<GlobalSearch onSearch={props.onSearch} index={props.searchIndex} />}
    >
      <section
        className="dashboard"
        data-edit={editing}
        onContextMenu={(e) => {
          if (!editing && !(e.target as Element).closest('[data-cell],button,input,a')) {
            e.preventDefault()
            show({ kind: 'menu', x: e.clientX, y: e.clientY })
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && !popup) {
            e.preventDefault()
            if (moving) pick(undefined)
            else change()
          }
        }}
      >
        <div className="widget-grid">
          <Fixed
            editing={editing}
            open={menu}
            bridge={
              'Data Bridge · ' +
              (status.label === 'Connected'
                ? 'Připojený · v' + status.version
                : status.label === 'Not connected'
                  ? 'Nepřipojený'
                  : 'Vyžaduje aktualizaci')
            }
          />
          {layout.map((t) => {
            const name = catalog[t.id][0]
            const possible = moving && !!move(layout, moving, t.cell)
            return (
              <section
                className="db-tile"
                key={t.id}
                data-id={t.id}
                data-size={t.size}
                style={position(t.cell, t.size)}
                data-cell={t.cell}
                data-move-source={moving === t || undefined}
                data-drop-target={over === t.cell || undefined}
                aria-label={'Widget ' + name}
              >
                <div className="db-content" inert={editing}>
                  <Contents {...props} tile={t} />
                </div>
                {editing && (
                  <>
                    <button
                      className="db-grip"
                      aria-pressed={moving === t}
                      aria-label={'Přesunout ' + name}
                      onClick={(e) => {
                        if (!e.detail || !drag.current?.started) select(moving ?? t, t.cell)
                      }}
                      onPointerDown={(e) => {
                        if (e.button !== 0) return
                        drag.current = { x: e.clientX, y: e.clientY, started: false }
                        e.currentTarget.setPointerCapture(e.pointerId)
                      }}
                      onPointerMove={(e) => {
                        const d = drag.current
                        if (
                          !d ||
                          !e.currentTarget.hasPointerCapture(e.pointerId) ||
                          (!d.started && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5)
                        )
                          return
                        d.started = true
                        pick(t)
                        highlight(dropAt(e, t))
                      }}
                      onPointerCancel={() => {
                        drag.current = undefined
                        pick(undefined)
                        highlight(undefined)
                      }}
                      onPointerUp={(e) => {
                        if (!drag.current?.started) return
                        const cell = dropAt(e, t)
                        if (cell !== undefined) select(t, cell)
                        else {
                          pick(undefined)
                          highlight(undefined)
                        }
                      }}
                    >
                      <GripVertical />
                    </button>
                    <button
                      className="db-corner"
                      aria-label={'Možnosti ' + name}
                      onClick={(e) => menu(e.currentTarget, t)}
                    >
                      <MoreHorizontal />
                    </button>
                    {possible && (
                      <button className="db-target" onClick={() => select(moving, t.cell)}>
                        Prohodit<span className="sr-only"> s {name}</span>
                      </button>
                    )}
                  </>
                )}
              </section>
            )
          })}
          {editing &&
            cells
              .filter((c) => fits(layout, c, 'XS'))
              .map((c) => {
                const possible = moving && move(layout, moving, c)
                return (
                  <button
                    key={c}
                    className="db-empty"
                    data-cell={c}
                    style={position(c, 'XS')}
                    data-drop-target={over === c || undefined}
                    disabled={!!moving && !possible}
                    onClick={() => (moving ? select(moving, c) : library(c))}
                  >
                    <Plus />
                    {moving ? 'Přesunout sem' : 'Přidat widget'}
                    <span className="sr-only"> na pozici {c + 1}</span>
                  </button>
                )
              })}
        </div>
        {editing && (
          <div className="db-toolbar">
            <span role="status">{moving ? 'Přesunout · ' + catalog[moving.id][0] : 'Úprava rozložení'}</span>
            <button onClick={() => library()}>Přidat widget</button>
            <button onClick={() => change()}>Zrušit</button>
            <button className="db-primary" onClick={() => commit(layout)}>
              Uložit změny
            </button>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        {popup && (
          <dialog
            key={popup.kind}
            className={'db-dialog db-' + (popup.kind === 'library' ? 'catalog' : popup.kind)}
            ref={dialog}
            onCancel={close}
            aria-label={
              popup.kind === 'menu'
                ? 'Možnosti'
                : popup.kind === 'reset'
                  ? 'Obnovit výchozí rozložení'
                  : popup.target
                    ? 'Změnit velikost widgetu'
                    : 'Knihovna widgetů'
            }
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect()
              if (
                e.target === e.currentTarget &&
                (e.clientX < r.left || e.clientY < r.top || e.clientX > r.right || e.clientY > r.bottom)
              )
                close()
            }}
          >
            {popup.kind === 'menu' &&
              (action ? (
                <>
                  <button
                    onClick={() => {
                      pick(action)
                      close()
                    }}
                  >
                    <Move />
                    Přesunout
                  </button>
                  <button onClick={() => library(undefined, action)}>
                    <Maximize2 />
                    Změnit velikost
                  </button>
                  <button onClick={() => change(layout.filter((t) => t !== action))}>
                    <Trash2 />
                    Odebrat z Dashboardu
                  </button>
                </>
              ) : (
                <>
                  <button onClick={() => change(saved)}>
                    <Settings2 />
                    Přizpůsobit Dashboard
                  </button>
                  <button onClick={() => library()}>
                    <Plus />
                    Přidat widget
                  </button>
                  <button onClick={() => show({ kind: 'reset' })}>
                    <RotateCcw />
                    Obnovit výchozí rozložení
                  </button>
                </>
              ))}
            {popup.kind === 'library' && (
              <Library
                layout={layout}
                target={popup.target}
                preferred={popup.cell}
                close={close}
                apply={(tile) => change([...layout.filter((t) => t.id !== tile.id), tile].sort(order))}
              />
            )}
            {popup.kind === 'reset' && (
              <>
                <div>
                  <h2>Obnovit výchozí rozložení?</h2>
                  <p>
                    Vlastní rozmístění a velikosti widgetů se nahradí výchozí sestavou. Vaše data i dock zůstanou beze
                    změny.
                  </p>
                </div>
                <footer>
                  <button onClick={close}>Zrušit</button>
                  <button className="db-primary" onClick={() => commit(defaults)}>
                    Obnovit rozložení
                  </button>
                </footer>
              </>
            )}
          </dialog>
        )}
      </section>
    </Screen>
  )
}

import { macColorPickerDisabled, macColorPickerMessage } from '../../../extension/colorPickerPlatform.js'
import { useEffect, useEffectEvent, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { readPreference, savePreference } from '../../core/data/preferences'
import { isColorRecord, type ColorBridge, type ColorRecord } from '../../core/bridge/colorBridge'

type EyeDropperConstructor = new () => {
  open(options?: { signal: AbortSignal }): Promise<{ sRGBHex: string }>
}

const storageKey = 'axo.color-picker.history'
const formats = ['HEX', 'RGB', 'HSL'] as const
type Format = (typeof formats)[number]

function readHistory(): ColorRecord[] {
  const value = readPreference(storageKey)
  if (!Array.isArray(value)) return []
  return value.flatMap((entry, index) => {
    if (isColorRecord(entry)) return [entry]
    if (typeof entry === 'string' && /^#[0-9a-f]{6}$/i.test(entry)) {
      return [{ id: `legacy-${index}-${entry}`, hex: entry, at: 0 }]
    }
    return []
  }).slice(0, 10)
}

function mergeHistory(...lists: ColorRecord[][]) {
  const unique = new Map(lists.flat().map((entry) => [entry.id, entry]))
  return Array.from(unique.values()).sort((a, b) => b.at - a.at).slice(0, 10)
}

function writeHistory(history: ColorRecord[]) {
  savePreference(storageKey, history)
}

function colorValues(hex: string): Record<Format, string> {
  const numeric = Number.parseInt(hex.slice(1), 16)
  const red = numeric >> 16
  const green = (numeric >> 8) & 255
  const blue = numeric & 255
  const [r, g, b] = [red, green, blue].map((channel) => channel / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const delta = max - min
  const lightness = (max + min) / 2
  const saturation = delta ? delta / (1 - Math.abs(2 * lightness - 1)) : 0
  let hue = 0

  if (delta) {
    if (max === r) hue = (g - b) / delta
    else if (max === g) hue = (b - r) / delta + 2
    else hue = (r - g) / delta + 4
    hue = (Math.round(hue * 60) + 360) % 360
  }

  return {
    HEX: hex,
    RGB: `rgb(${red}, ${green}, ${blue})`,
    HSL: `hsl(${hue}, ${Math.round(saturation * 100)}%, ${Math.round(lightness * 100)}%)`,
  }
}

export function ColorPicker({ bridge, actionHost }: { bridge: ColorBridge, actionHost: HTMLElement | null }) {
  const [history, setHistory] = useState(readHistory)
  const [color, setColor] = useState(() => history[0]?.hex)
  const [format, setFormat] = useState<Format>('HEX')
  const [open, setOpen] = useState(false)
  const [picking, setPicking] = useState(false)
  const [status, setStatus] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const picker = useRef<AbortController | null>(null)
  const panelId = useId()
  const values = color ? colorValues(color) : undefined

  const receive = useEffectEvent((colors: ColorRecord[]) => {
    const previous = mergeHistory(readHistory(), history)
    const next = mergeHistory(colors, previous)
    if (next.length === history.length && next.every(({ id }, index) => id === history[index].id)) return
    setHistory(next)
    writeHistory(next)
    const newest = next[0]
    if (newest && colors.some(({ id }) => id === newest.id) && !history.some(({ id }) => id === newest.id)) {
      setColor(newest.hex)
      setFormat('HEX')
      setOpen(true)
      setStatus(newest.copied ? 'Barva zkopírována.' : 'Automatické kopírování se nezdařilo. Kliknutím zkopírujte hodnotu.')
    }
  })

  useEffect(() => { receive(bridge.colors) }, [bridge.colors])

  useEffect(() => () => picker.current?.abort(), [])

  useEffect(() => {
    if (!open || picking) return

    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target) && !actionHost?.contains(event.target)) setOpen(false)
    }

    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      if (bridge.armed) bridge.cancel()
      setOpen(false)
      if (root.current?.contains(document.activeElement)) trigger.current?.focus()
    }

    if (!bridge.armed) document.addEventListener('pointerdown', dismiss)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, picking, bridge, actionHost])

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setStatus('Barva zkopírována.')
    } catch {
      setStatus('Kopírování do schránky se nezdařilo.')
    }
  }

  async function pickHere() {
    if (macColorPickerDisabled || picker.current) return
    setOpen(true)
    setStatus('')
    const EyeDropper = (window as Window & { EyeDropper?: EyeDropperConstructor }).EyeDropper
    if (!EyeDropper) {
      setStatus('Tento prohlížeč nepodporuje výběr barvy z obrazovky.')
      return
    }

    const controller = new AbortController()
    picker.current = controller
    setPicking(true)
    try {
      const { sRGBHex } = await new EyeDropper().open({ signal: controller.signal })
      const hex = sRGBHex.toUpperCase()
      const next = mergeHistory([{ id: crypto.randomUUID(), hex, at: Date.now() }], readHistory(), history)
      setColor(hex)
      setFormat('HEX')
      setHistory(next)
      writeHistory(next)
      void copy(hex)
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        setOpen(history.length > 0)
      } else {
        setStatus('Výběr barvy se nepodařilo spustit.')
      }
    } finally {
      picker.current = null
      setPicking(false)
    }
  }

  function pick() {
    if (macColorPickerDisabled) {
      setOpen(value => !value)
      return
    }
    if (picker.current) return
    if (bridge.armed) {
      bridge.cancel()
      setOpen(false)
      return
    }
    setOpen(true)
    setStatus('')
    if (!bridge.arm()) void pickHere()
  }

  return (
    <div ref={root}>
      <button ref={trigger} type="button" className="nav-item header-icon-button"
        aria-label="Color Picker" title="Color Picker" aria-expanded={open} aria-controls={panelId}
        onClick={pick}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown' || picker.current) return
          event.preventDefault()
          setStatus('')
          setOpen(true)
        }}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m19 3 2 2a2 2 0 0 1 0 2.8L17.8 11l1 1-2 2-1-1L8 20.8 3 21l.2-5L11 8.2l-1-1 2-2 1 1L16.2 3a2 2 0 0 1 2.8 0Z" />
          <path d="m11 8 5 5" />
        </svg>
      </button>

      {actionHost && createPortal(
        <button type="button" className="nav-item border border-neutral-300" onClick={pick}
          aria-expanded={open} aria-controls={panelId}>{macColorPickerDisabled ? 'Historie barev' : 'Vybrat barvu'}</button>, actionHost,
      )}

      <section id={panelId} hidden={!open} className="color-picker-panel widget space-y-3"
        aria-label="Color Picker">
        {macColorPickerDisabled && <p className="text-sm">{macColorPickerMessage}</p>}
        {picking && <p role="status" className="text-sm">Vyberte barvu na obrazovce. Esc výběr zruší.</p>}
        {bridge.armed && (
          <div className="space-y-2 text-sm">
            <p role="status">{bridge.message ?? 'Přepněte na cílovou kartu a potvrďte pipetu na stránce.'}</p>
            <div className="flex flex-wrap gap-1">
              <button type="button" className="nav-item" onClick={() => { bridge.cancel(); void pickHere() }}>Vybrat v AXO</button>
              <button type="button" className="nav-item" onClick={() => { bridge.cancel(); setOpen(false) }}>Zrušit</button>
            </div>
          </div>
        )}
        {!picking && !bridge.armed && values && (
          <>
            <div className="flex items-center gap-2">
              <span className="size-9 shrink-0 rounded border border-neutral-300"
                style={{ backgroundColor: color }} aria-label={`Náhled ${color}`} role="img" />
              <button type="button" className="nav-item min-w-0 flex-1 border border-neutral-300 font-mono"
                title="Zkopírovat hodnotu" onClick={() => void copy(values[format])}>{values[format]}</button>
            </div>
            <div className="flex gap-1" role="group" aria-label="Formát barvy">
              {formats.map((item) => (
                <button key={item} type="button" className="nav-item flex-1 aria-pressed:bg-neutral-200"
                  aria-pressed={format === item} onClick={() => { setFormat(item); setStatus('') }}>{item}</button>
              ))}
            </div>
          </>
        )}
        {!picking && !bridge.armed && history.length > 0 && (
          <ul className="flex flex-wrap gap-2" aria-label="Historie barev">
            {history.map(({ hex, id }) => (
              <li key={id}>
                <button type="button" className="block size-7 rounded border border-neutral-300"
                  style={{ backgroundColor: hex }} aria-label={`Zkopírovat ${hex}`} title={hex}
                  onClick={() => { setColor(hex); void copy(colorValues(hex)[format]) }} />
              </li>
            ))}
          </ul>
        )}
        {!picking && !bridge.armed && (bridge.message || status) && <p role="status" className="text-xs">{bridge.message || status}</p>}
      </section>
    </div>
  )
}

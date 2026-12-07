import { useEffect, useId, useRef, useState } from 'react'

type EyeDropperConstructor = new () => {
  open(options?: { signal: AbortSignal }): Promise<{ sRGBHex: string }>
}

const storageKey = 'axo.color-picker.history'
const formats = ['HEX', 'RGB', 'HSL'] as const
type Format = (typeof formats)[number]

function readHistory(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
    return Array.isArray(value)
      ? value.filter((hex): hex is string => typeof hex === 'string' && /^#[0-9a-f]{6}$/i.test(hex)).slice(0, 10)
      : []
  } catch {
    return []
  }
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

export function ColorPicker() {
  const [history, setHistory] = useState(readHistory)
  const [color, setColor] = useState(() => history[0])
  const [format, setFormat] = useState<Format>('HEX')
  const [open, setOpen] = useState(false)
  const [picking, setPicking] = useState(false)
  const [status, setStatus] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const picker = useRef<AbortController | null>(null)
  const panelId = useId()
  const values = color ? colorValues(color) : undefined

  useEffect(() => () => picker.current?.abort(), [])

  useEffect(() => {
    if (!open || picking) return

    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
    }

    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      setOpen(false)
      if (root.current?.contains(document.activeElement)) trigger.current?.focus()
    }

    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, picking])

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setStatus('Barva zkopírována.')
    } catch {
      setStatus('Kopírování do schránky se nezdařilo.')
    }
  }

  async function pick() {
    if (picker.current) return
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
      const next = [hex, ...history].slice(0, 10)
      setColor(hex)
      setFormat('HEX')
      setHistory(next)
      try {
        localStorage.setItem(storageKey, JSON.stringify(next))
      } catch {
        // The current selection remains available if storage is disabled.
      }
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

  return (
    <div ref={root}>
      <button ref={trigger} type="button" className="nav-item header-icon-button"
        aria-label="Color Picker" title="Color Picker" aria-expanded={open} aria-controls={panelId}
        onClick={() => void pick()}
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

      <section id={panelId} hidden={!open} className="color-picker-panel widget space-y-3"
        aria-label="Color Picker">
        {picking && <p role="status" className="text-sm">Vyberte barvu na obrazovce. Esc výběr zruší.</p>}
        {!picking && values && (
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
        {!picking && history.length > 0 && (
          <ul className="flex flex-wrap gap-2" aria-label="Historie barev">
            {history.map((hex, index) => (
              <li key={`${hex}-${index}`}>
                <button type="button" className="block size-7 rounded border border-neutral-300"
                  style={{ backgroundColor: hex }} aria-label={`Zkopírovat ${hex}`} title={hex}
                  onClick={() => { setColor(hex); void copy(colorValues(hex)[format]) }} />
              </li>
            ))}
          </ul>
        )}
        {!picking && status && <p role="status" className="text-xs">{status}</p>}
      </section>
    </div>
  )
}

import { useState } from 'react'
import { ArrowUpRight, Circle, Crop, FlipHorizontal, Frame, Highlighter, Pipette, RotateCw, Square, Sun, Type } from 'lucide-react'
import type { Size } from './editorRegion'

export const tools = {
  arrow: ['Šipka', ArrowUpRight], rectangle: ['Obdélník', Square], ellipse: ['Elipsa', Circle],
  text: ['Text', Type], highlight: ['Zvýraznění', Highlighter], blur: ['Rozmazání', Sun],
  crop: ['Ořez', Crop], rotate: ['Otočení', RotateCw], flip: ['Převrácení', FlipHorizontal], border: ['Okraje', Frame],
} as const
export type Tool = keyof typeof tools
export const dimensions = ({ width, height }: Size) => `${width} × ${height} px`

export function ToolRail({ tool, choose, disabled }: { tool?: Tool; choose: (next: Tool) => void; disabled: boolean }) {
  const [tip, setTip] = useState<{ key: Tool; top: number }>()
  function show(key: Tool, button: HTMLButtonElement) {
    const rect = button.getBoundingClientRect()
    const rail = button.parentElement!.getBoundingClientRect()
    const center = rect.top + rect.height / 2
    setTip(center < rail.top || center > rail.bottom ? undefined : { key, top: center - rail.top })
  }
  function hide(key: Tool) {
    setTip(current => current?.key === key ? undefined : current)
  }
  // The rail scrolls on short screens. Its single label sits outside the clipping panel.
  return <div className="relative min-h-0">
    <div className="ed-rail panel h-full" role="group" aria-label="Nástroje pro úpravy"
      onScroll={event => {
        if (tip) show(tip.key, event.currentTarget.querySelector(`[data-tool="${tip.key}"]`)!)
      }}>
      {(Object.keys(tools) as Tool[]).map(key => {
        const [title, Icon] = tools[key]
        return <button key={key} type="button" className="ui-button" data-tool={key}
          aria-label={title} aria-pressed={key === tool} disabled={disabled} onClick={() => choose(key)}
          onPointerEnter={event => show(key, event.currentTarget)} onPointerLeave={() => hide(key)}
          onFocus={event => { if (event.currentTarget.matches(':focus-visible')) show(key, event.currentTarget) }}
          onBlur={() => hide(key)} onKeyDown={event => { if (event.key === 'Escape') hide(key) }}>
          <Icon size={17} strokeWidth={1.7} />
        </button>
      })}
    </div>
    {tip && <span role="tooltip" aria-hidden="true" style={{ top: tip.top }}
      className="pointer-events-none absolute left-full z-10 ml-1 w-max -translate-y-1/2 rounded bg-primary px-2 py-1 text-xs text-primary-foreground">
      {tools[tip.key][0]}
    </span>}
  </div>
}

function divisor(a: number, b: number): number {
  return b ? divisor(b, a % b) : a
}

export function Parameters({ name, format, size }: { name: string; format?: string; size: Size }) {
  const d = divisor(size.width, size.height)
  return <>
    <dl className="ed-details">
      <dt>Název</dt><dd>{name}</dd>
      <dt>Rozměry</dt><dd>{dimensions(size)}</dd>
      <dt>Poměr stran</dt><dd>{size.width / d} : {size.height / d}</dd>
      <dt>Formát</dt><dd>{format?.replace(/^image\//, '').toUpperCase() || 'Neznámý'}</dd>
    </dl>
    <p className="ed-note mt-auto">Vyberte nástroj na levé liště pro anotaci, ořez, otočení nebo rozmazání citlivých údajů.</p>
  </>
}

const palette: Record<string, string> = {
  '#ef4444': 'Červená', '#171717': 'Černá', '#ffffff': 'Bílá', '#2563eb': 'Modrá', '#f59e0b': 'Oranžová',
}

export function ColorChoice({ label, value, change }: { label: string; value: string; change: (color: string) => void }) {
  return <div role="group" aria-label={label}>
    <div className="ed-caption">{label}<strong>{palette[value] ?? value.toUpperCase()}</strong></div>
    <div className="flex flex-wrap gap-2">
      {Object.entries(palette).map(([color, name]) =>
        <button key={color} type="button" className="ed-color" style={{ backgroundColor: color }} title={name}
          aria-label={name} aria-pressed={value === color} onClick={() => change(color)} />)}
      <label className="ed-color relative" title="Vlastní barva" style={{ backgroundColor: palette[value] ? undefined : value }}>
        <Pipette size={14} className={palette[value] ? '' : 'text-white mix-blend-difference'} />
        <input type="color" aria-label="Vlastní barva" className="absolute inset-0 size-full cursor-pointer opacity-0"
          value={value} onChange={event => change(event.target.value)} />
      </label>
    </div>
  </div>
}

export function Range({ label, value, change, min = 1, max, unit = 'px' }: {
  label: string; value: number; change: (n: number) => void; min?: number; max: number; unit?: string
}) {
  return <label>
    <span className="ed-caption">{label}<strong>{value} {unit}</strong></span>
    <input className="block w-full cursor-pointer" type="range" min={min} max={max} value={value} aria-label={label}
      onChange={e => change(e.target.valueAsNumber)} />
  </label>
}

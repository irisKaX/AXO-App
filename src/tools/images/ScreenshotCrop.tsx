import { useRef, useState, type PointerEvent } from 'react'
import { Lock, LockOpen, RotateCcw } from 'lucide-react'
import type { Region } from './imageEdits'
import { ScreenshotCanvas } from './ScreenshotCanvas'
import { filename, type Shot } from './screenshotFiles'

function clamp(n: number, max: number, min = 0) {
  return Math.max(min, Math.min(Math.round(n), max))
}

// Resize from a fixed corner. Enforce the ratio against both available edges.
function size(w: number, h: number, maxW: number, maxH: number, ratio?: number) {
  if (!ratio) return { width: clamp(w, maxW, 1), height: clamp(h, maxH, 1) }
  const width = Math.min(Math.max(1, w), maxW, maxH * ratio)
  return { width: clamp(width, maxW, 1), height: clamp(width / ratio, maxH, 1) }
}

const handles = {
  nw: 'left-0 top-0 cursor-nwse-resize', ne: 'right-0 top-0 cursor-nesw-resize',
  sw: 'left-0 bottom-0 cursor-nesw-resize', se: 'right-0 bottom-0 cursor-nwse-resize',
}
const fields = { width: 'Šířka', height: 'Výška', x: 'Pozice X', y: 'Pozice Y' }

export function ScreenshotCrop({ shot, apply, cancel }: {
  shot: Shot; apply: (region?: Region) => void; cancel: () => void
}) {
  const { width: w, height: h } = shot
  const original = { x: 0, y: 0, width: w, height: h }
  const [rect, setRect] = useState<Region>(shot.crop ?? original)
  const [ratio, setRatio] = useState<number>()
  const drag = useRef<{ start: Region; x: number; y: number; handle: string } | null>(null)

  function move(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return
    const { start, x, y, handle } = drag.current
    const frame = event.currentTarget.parentElement!.getBoundingClientRect()
    const dx = (event.clientX - x) * w / frame.width
    const dy = (event.clientY - y) * h / frame.height
    if (!handle) {
      setRect({ ...start, x: clamp(start.x + dx, w - start.width), y: clamp(start.y + dy, h - start.height) })
      return
    }
    const west = handle.includes('w')
    const north = handle.includes('n')
    const ax = start.x + (west ? start.width : 0)
    const ay = start.y + (north ? start.height : 0)
    const width = start.width + (west ? -dx : dx)
    const height = start.height + (north ? -dy : dy)
    const next = size(ratio && Math.abs(dy) > Math.abs(dx) ? height * ratio : width, height,
      west ? ax : w - ax, north ? ay : h - ay, ratio)
    setRect({ ...next, x: west ? ax - next.width : ax, y: north ? ay - next.height : ay })
  }

  function edit(key: keyof Region, value: number) {
    if (key === 'x' || key === 'y') {
      setRect({ ...rect, [key]: clamp(value, key === 'x' ? w - rect.width : h - rect.height) })
    } else {
      const width = key === 'width' ? value : ratio ? value * ratio : rect.width
      setRect({ ...rect, ...size(width, key === 'height' ? value : rect.height, w - rect.x, h - rect.y, ratio) })
    }
  }

  return <>
    <ScreenshotCanvas file={shot.original} width={w} height={h} name={filename(shot)}>
      <div className="absolute cursor-move border border-white" style={{
        left: rect.x / w * 100 + '%', top: rect.y / h * 100 + '%',
        width: rect.width / w * 100 + '%', height: rect.height / h * 100 + '%',
        boxShadow: '0 0 0 99999px rgb(0 0 0 / 55%), inset 0 0 0 1px #171717',
      }} onPointerDown={e => {
        if (e.button !== 0) return
        e.stopPropagation()
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { start: rect, x: e.clientX, y: e.clientY, handle: (e.target as HTMLElement).dataset.handle ?? '' }
      }} onPointerMove={move} onLostPointerCapture={() => { drag.current = null }}>
        {Object.entries(handles).map(([key, position]) => <span key={key} data-handle={key}
          className={'absolute size-4 rounded-sm border border-black bg-white ' + position} />)}
      </div>
    </ScreenshotCanvas>
    <div className="widget space-y-4">
      <h3 className="font-semibold">Ořez snímku</h3>
      <p className="text-sm">Přesuňte výřez tažením a upravte jeho rohy nebo zadejte hodnoty v pixelech.</p>
      <div className="grid grid-cols-2 gap-3">
        {(Object.keys(fields) as (keyof Region)[]).map(key =>
          <NumberField key={key} label={fields[key]} value={rect[key]} update={v => edit(key, v)} />)}
      </div>
      <div className="flex flex-wrap gap-1">
        <button className="ui-button" aria-pressed={!!ratio} onClick={() => setRatio(ratio ? undefined : rect.width / rect.height)}>
          {ratio ? <Lock size={15} /> : <LockOpen size={15} />}{ratio ? 'Uzamčeno' : 'Volný poměr'}</button>
        {([[16, 9], [4, 3], [1, 1]]).map(([a, b]) =>
          <button key={a} data-ratio={a} className="ui-button" aria-pressed={ratio === a / b} onClick={() => {
            const next = size(w, h, w, h, a / b)
            setRatio(a / b)
            setRect({ ...next, x: Math.floor((w - next.width) / 2), y: Math.floor((h - next.height) / 2) })
          }}>{a}:{b}</button>)}
      </div>
      <p className="text-xs text-muted-foreground">Originál {w} × {h} px zůstane v galerii dostupný.</p>
      <div className="grid gap-2">
        <button className="ui-button ui-button-primary" onClick={() => apply(rect.width === w && rect.height === h ? undefined : rect)}>Použít ořez</button>
        <button className="ui-button" onClick={() => { setRect(original); setRatio(undefined) }}><RotateCcw size={15} />Obnovit originál</button>
        <button className="ui-button" onClick={cancel}>Zrušit</button>
      </div>
    </div>
  </>
}

function NumberField({ label, value, update }: { label: string; value: number; update: (v: number) => void }) {
  const [draft, setDraft] = useState<string>()
  return <label className="grid min-w-0 gap-1 text-sm">{label}
    <input type="number" className="ui-field min-w-0" value={draft ?? value}
      onChange={e => setDraft(e.target.value)}
      onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
      onBlur={e => {
        if (draft && Number.isFinite(e.target.valueAsNumber)) update(e.target.valueAsNumber)
        setDraft(undefined)
      }} />
  </label>
}

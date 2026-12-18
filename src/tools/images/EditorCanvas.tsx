import { useEffect, useState, type PointerEvent, type RefObject } from 'react'
import { arrowPath, type Point, type Region } from './imageEdits'
import { regionAt, type Gesture, type Size } from './editorRegion'
import type { Tool } from './EditorTools'

type Drag = Gesture & { end: Point; pointer: number }
const handles = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']

export function EditorCanvas({ canvas, size, wide, tool, stroke, color, region, ratio, finish }: {
  canvas: RefObject<HTMLCanvasElement | null>
  size?: Size
  wide: boolean
  tool?: Tool
  stroke: number
  color: string
  region?: Region
  ratio?: number
  finish: (start: Point, end: Point, rect: Region, adjust: boolean) => void
}) {
  const [drag, setDrag] = useState<Drag>()
  useEffect(() => setDrag(undefined), [tool, size])
  const drawing = tool && tool !== 'rotate' && tool !== 'flip' && tool !== 'border'
  const box = drag && size ? regionAt(drag, drag.end, size, ratio) : region
  const area = tool === 'crop' || tool === 'blur'

  function point(event: PointerEvent): Point {
    const node = canvas.current!
    const rect = node.getBoundingClientRect()
    return {
      x: Math.max(0, Math.min(node.width, Math.round((event.clientX - rect.left) * node.width / rect.width))),
      y: Math.max(0, Math.min(node.height, Math.round((event.clientY - rect.top) * node.height / rect.height))),
    }
  }

  return <div hidden={!size} className="ed-image" data-drawing={!!drawing}
    style={size && { width: wide ? `min(100%, ${size.width}px)` :
      `min(100%, ${Math.max(360, size.width)}px, ${100 * size.width / size.height}cqh)` }}
    onPointerDown={event => {
      if (!drawing || !size || event.button !== 0 || !event.isPrimary) return
      const start = point(event)
      if (tool === 'text') return finish(start, start, { ...start, width: 0, height: 0 }, false)
      const handle = (event.target as HTMLElement).dataset.handle
      event.currentTarget.setPointerCapture(event.pointerId)
      setDrag({ start, end: start, handle, initial: handle ? region : undefined, pointer: event.pointerId })
    }}
    onPointerMove={event => {
      if (drag?.pointer === event.pointerId) setDrag({ ...drag, end: point(event) })
    }}
    onPointerUp={event => {
      if (drag?.pointer !== event.pointerId || !size) return
      setDrag(undefined)
      const end = point(event)
      if (end.x === drag.start.x && end.y === drag.start.y) return
      finish(drag.start, end, regionAt(drag, end, size, ratio), !!drag.initial)
    }}
    onPointerCancel={() => setDrag(undefined)}
    onLostPointerCapture={() => setDrag(undefined)}>
    <canvas ref={canvas} aria-label="Náhled upravovaného obrázku" className="block h-auto w-full" />
    {area && box && size && <div className={'ed-region ed-' + tool} data-handle="move" style={{
      left: box.x / size.width * 100 + '%', top: box.y / size.height * 100 + '%',
      width: box.width / size.width * 100 + '%', height: box.height / size.height * 100 + '%',
    }}>
      {handles.map(handle => <span key={handle} data-handle={handle} />)}
    </div>}
    {!area && drag && box && size && <svg className="pointer-events-none absolute inset-0 size-full"
      viewBox={`0 0 ${size.width} ${size.height}`} fill="none" stroke={color} strokeWidth={stroke} aria-hidden="true">
      {tool === 'arrow' ? <path d={arrowPath(drag.start, drag.end, stroke)} /> :
        tool === 'ellipse' ? <ellipse cx={box.x + box.width/2} cy={box.y + box.height/2} rx={box.width/2} ry={box.height/2} /> :
        tool === 'highlight' ? <rect {...box} fill={color} opacity={0.32} stroke="none" /> : <rect {...box} />}
    </svg>}
  </div>
}

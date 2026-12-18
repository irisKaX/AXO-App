import { selection, type Point, type Region } from './imageEdits'

export type Size = Pick<Region, 'width' | 'height'>
export type Gesture = { start: Point; initial?: Region; handle?: string }

const limit = (value: number, max: number) => Math.max(0, Math.min(max, Math.round(value)))

export function centered({ width, height }: Size, ratio?: number): Region {
  const w = Math.max(1, Math.round(ratio ? Math.min(width, height * ratio) : width * 0.76))
  const h = Math.max(1, Math.round(ratio ? Math.min(height, width / ratio) : height * 0.66))
  return { x: Math.floor((width - w) / 2), y: Math.floor((height - h) / 2), width: w, height: h }
}

// Always calculate from the initial selection. Dragging past an edge and back
// must not accumulate rounding errors or cause the opposite edge to drift.
export function regionAt({ start, handle, initial }: Gesture, end: Point, size: Size, ratio?: number): Region {
  const { width, height } = size
  const dx = end.x - start.x, dy = end.y - start.y
  if (initial && handle === 'move') {
    return { ...initial, x: limit(initial.x + dx, width - initial.width), y: limit(initial.y + dy, height - initial.height) }
  }
  if (!initial && !ratio) return selection(start, end)
  const west = handle ? handle.includes('w') : dx < 0
  const north = handle ? handle.includes('n') : dy < 0
  const horizontal = !handle || /w|e/.test(handle)
  const vertical = !handle || /n|s/.test(handle)
  const ax = initial ? initial.x + (west ? initial.width : 0) : start.x
  const ay = initial ? initial.y + (north ? initial.height : 0) : start.y
  const maxW = west ? ax : width - ax
  const maxH = north ? ay : height - ay
  let w = (initial?.width ?? 0) + (horizontal ? (west ? -dx : dx) : 0)
  let h = (initial?.height ?? 0) + (vertical ? (north ? -dy : dy) : 0)
  if (ratio) {
    const byHeight = !horizontal || (vertical && Math.abs(dy) * ratio > Math.abs(dx))
    w = Math.min(byHeight ? h * ratio : w, maxW, maxH * ratio)
    h = w / ratio
  }
  w = limit(Math.max(1, w), maxW)
  h = limit(Math.max(1, h), maxH)
  return { x: west ? ax - w : ax, y: north ? ay - h : ay, width: w, height: h }
}

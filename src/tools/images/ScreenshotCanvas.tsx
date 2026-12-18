import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Maximize, Minus, Plus } from 'lucide-react'

type Point = { x: number; y: number }

export function ScreenshotCanvas({ file, width, height, name, fitWidth = false, children }: {
  file: Blob; width: number; height: number; name: string; fitWidth?: boolean; children?: ReactNode
}) {
  const view = useRef<HTMLDivElement>(null)
  const drag = useRef<Point | null>(null)
  const anchor = useRef<Point | null>(null)
  const [url, setUrl] = useState('')
  const [fit, setFit] = useState(1)
  const [across, setAcross] = useState(1)
  // Open whole pages at readable width. The existing Fit control still shows the entire image.
  const [zoom, setZoom] = useState<number | 'width' | undefined>(fitWidth ? 'width' : undefined)
  const scale = zoom === 'width' ? across : zoom ?? fit
  const max = Math.max(4, fit)
  const min = Math.min(0.1, fit)
  useEffect(() => {
    const source = URL.createObjectURL(file)
    setUrl(source)
    return () => URL.revokeObjectURL(source)
  }, [file])

  useLayoutEffect(() => {
    const node = view.current!
    const observer = new ResizeObserver(() => {
      if (node.offsetWidth && node.offsetHeight) {
        setAcross(Math.min(1, node.clientWidth / width))
        setFit(Math.min(node.offsetWidth / width, node.offsetHeight / height, 1))
      }
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [width, height])

  function change(next?: number) {
    const node = view.current!
    anchor.current = next === undefined ? null : {
      x: (node.scrollLeft + node.clientWidth / 2) / node.scrollWidth,
      y: (node.scrollTop + node.clientHeight / 2) / node.scrollHeight,
    }
    setZoom(next === undefined ? undefined : Math.max(min, Math.min(max, next)))
  }

  useLayoutEffect(() => {
    const node = view.current!
    const point = anchor.current
    if (point) {
      node.scrollLeft = point.x * node.scrollWidth - node.clientWidth / 2
      node.scrollTop = point.y * node.scrollHeight - node.clientHeight / 2
      anchor.current = null
    }
  }, [scale])

  return <div className="widget flex min-w-0 flex-col gap-3 p-3">
    <div className="flex flex-wrap items-center justify-center gap-1">
      <button className="ui-button px-2" aria-label="Zmenšit" disabled={scale <= min} onClick={() => change(scale / 1.4)}><Minus size={16} /></button>
      <span className="min-w-14 text-center text-sm tabular-nums">{Math.round(scale * 100)} %</span>
      <button className="ui-button px-2" aria-label="Zvětšit" disabled={scale >= max} onClick={() => change(scale * 1.4)}><Plus size={16} /></button>
      <button className="ui-button" onClick={() => change(1)}>1:1</button>
      <button className="ui-button" onClick={() => change()}><Maximize size={15} />Přizpůsobit</button>
    </div>
    <div ref={view} tabIndex={0} role="region" aria-label="Náhled snímku, posun tažením nebo šipkami"
      className="flex h-[clamp(240px,47dvh,760px)] flex-auto cursor-grab touch-none overflow-auto rounded-md bg-muted select-none active:cursor-grabbing"
      onPointerDown={e => {
        if (e.button !== 0) return
        const node = e.currentTarget
        node.setPointerCapture(e.pointerId)
        drag.current = { x: node.scrollLeft + e.clientX, y: node.scrollTop + e.clientY }
      }}
      onPointerMove={e => {
        if (!drag.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return
        e.currentTarget.scrollTo(drag.current.x - e.clientX, drag.current.y - e.clientY)
      }}
      onLostPointerCapture={() => { drag.current = null }}>
      <div className="relative m-auto shrink-0 overflow-hidden" style={{ width: width * scale, height: height * scale }}>
        {url && <img className="h-full w-full max-w-none" draggable={false} src={url} alt={name} />}
        {children}
      </div>
    </div>
  </div>
}

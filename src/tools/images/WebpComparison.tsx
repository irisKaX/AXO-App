import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronsLeftRight, Columns2, Download, Maximize, PencilLine, ZoomIn, ZoomOut } from 'lucide-react'
import type { ImageMetadata, WorkspaceImage } from '../../core/data/imageWorkspace'
import { downloadImage, webpName } from '../../core/services/webp'

export function bytes(n: number) {
  if (n < 1000) return n + ' B'
  return (n / (n >= 1e6 ? 1e6 : 1000)).toLocaleString('cs-CZ', { maximumFractionDigits: 2 }) + (n >= 1e6 ? ' MB' : ' kB')
}

export function format(metadata: ImageMetadata) {
  const name = metadata.format?.split('/').pop()?.toLowerCase()
  return ({ jpeg: 'JPG', 'svg+xml': 'SVG', 'x-icon': 'ICO', 'vnd.microsoft.icon': 'ICO', webp: 'WebP' } as Record<string,string>)[name ?? '']
    ?? name?.toUpperCase() ?? 'Obrázek'
}

export function dimensions({ width, height }: ImageMetadata) {
  return width && height ? width + ' × ' + height + ' px' : 'Rozměry nezjištěny'
}

export function Savings({ before, after, compact }: { before: number; after: number; compact?: boolean }) {
  const difference = before - after
  const exact = Math.abs(difference).toLocaleString('cs-CZ') + ' B'
  const percent = before ? Math.abs(difference / before * 100).toLocaleString('cs-CZ', { maximumFractionDigits: 1 }) : '0'
  const label = difference === 0 ? 'Stejná velikost' : difference < 0 ? 'Nárůst' : 'Úspora'
  return <div className="space-y-1 text-xs tabular-nums">
    <div className={difference < 0 ? 'font-medium text-destructive' : 'font-medium'} title={exact}>
      {label}{difference !== 0 && ' ' + percent + ' % · ' + (compact ? bytes(Math.abs(difference)) : exact)}
    </div>
    <div aria-hidden className="space-y-0.5">
      <div className="h-1 rounded-full bg-input" style={{ width: before / Math.max(before, after, 1) * 100 + '%' }} />
      <div className="h-1 rounded-full bg-primary" style={{ width: after / Math.max(before, after, 1) * 100 + '%' }} />
    </div>
  </div>
}

function showDialog(node: HTMLDialogElement | null) {
  node?.showModal()
}

// A transparent margin can occupy an entire half of a product photo. Start the
// divider over the subject in that case, without cropping or changing the files.
function initialSplit(image: HTMLImageElement) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const context = canvas.getContext('2d')
  if (!context) return 50
  let pixels
  try {
    context.drawImage(image, 0, 0, 128, 128)
    pixels = context.getImageData(0, 0, 128, 128).data
  } catch {
    // A non-readable preview still supports manual comparison.
    return 50
  }
  let left = 128, right = 0
  for (let i = 3; i < pixels.length; i += 4) {
    if (!pixels[i]) continue
    const x = (i >> 2) % 128
    left = Math.min(left, x)
    right = Math.max(right, x + 1)
    if (left < 64 && right > 64) return 50
  }
  return right ? Math.round((left + right) * 50 / 128) : 50
}

function clamp(value: number, limit: number) {
  return Math.max(-limit, Math.min(value, limit))
}

// AXO Aurora: the transparency grid stays neutral grey whatever the tint of the surfaces.
const checker = 'repeating-conic-gradient(var(--checker-light, #f4f4f5) 0% 25%,var(--checker-dark, #dfdfe2) 0% 50%)'

export function WebpComparison({ image, onClose, onEdit }: {
  image: WorkspaceImage
  onClose: () => void
  onEdit: () => void
}) {
  const [start, setStart] = useState(50)
  const [position, setPosition] = useState<number>()
  const split = position ?? start
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const slider = useRef<HTMLInputElement>(null)
  const drag = useRef<{ x: number; y: number } | null>(null)
  const [zoom, setZoom] = useState(1)
  const [urls, setUrls] = useState<string[]>([])
  const [failed, setFailed] = useState(false)
  const view = useRef<HTMLDivElement>(null)
  const input = image.input ?? image.original
  const file = input.file!
  const output = image.output!
  useEffect(() => {
    const pair = [URL.createObjectURL(file), URL.createObjectURL(output)]
    setUrls(pair)
    return () => pair.forEach(url => URL.revokeObjectURL(url))
  }, [file, output])

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize(entry.contentRect))
    observer.observe(view.current!)
    return () => observer.disconnect()
  }, [])

  // Fit each file without distortion. Clip both at ONE screen position, even
  // with an unlocked aspect ratio, zoom or an off-centre view.
  const layers = [input.metadata, image.currentMetadata].map(meta => {
    const width = meta.width!, height = meta.height!
    const scale = Math.min(size.width / width, size.height / height) * zoom
    return { width: width * scale, height: height * scale }
  })
  const fullWidth = Math.max(...layers.map(layer => layer.width))
  const fullHeight = Math.max(...layers.map(layer => layer.height))
  const width = Math.min(size.width, fullWidth), height = Math.min(size.height, fullHeight)
  const limitX = (fullWidth - width) / 2, limitY = (fullHeight - height) / 2
  const x = clamp(pan.x, limitX), y = clamp(pan.y, limitY)

  // Keep the same focal point in both files. A narrower layer stops at its edge.
  function offset(length: number, viewport: number, displacement: number, full: number) {
    const margin = (viewport - length) / 2
    return margin + clamp(full ? displacement * length / full : 0, Math.max(0, -margin))
  }

  function magnify(next: number) {
    setPan({ x: next === 1 ? 0 : x * next / zoom, y: next === 1 ? 0 : y * next / zoom })
    setZoom(next)
  }

  function move(event: React.PointerEvent<HTMLDivElement>) {
    if (drag.current) {
      setPan({ x: clamp(event.clientX - drag.current.x, limitX), y: clamp(event.clientY - drag.current.y, limitY) })
    } else {
      const rect = event.currentTarget.getBoundingClientRect()
      setPosition(Math.max(0, Math.min(100, Math.round(100 * (event.clientX - rect.left) / rect.width))))
    }
  }

  return createPortal(<dialog ref={showDialog} onClose={onClose} aria-label="Porovnání obrázků"
    className="m-auto max-h-[94dvh] w-[94vw] max-w-6xl space-y-3 overflow-auto rounded-lg bg-card p-4 text-foreground backdrop:bg-black/70">
    <div className="flex flex-wrap items-center gap-2">
      <Columns2 size={18}/><h3 className="min-w-0 flex-1 truncate font-semibold">{image.input?.file instanceof File ? image.input.file.name : image.original.name}</h3>
      <button className="ui-button" onClick={onClose}>Zavřít</button>
    </div>
    <div ref={view} className="flex h-[clamp(14rem,52dvh,46rem)] items-center justify-center overflow-hidden rounded border border-border bg-muted/50">
      <div className="relative touch-none select-none" style={{ width, height, cursor: zoom > 1 ? 'grab' : 'ew-resize' }}
        title={zoom > 1 ? 'Tažením čáry porovnáte snímky. Tažením obrázku posunete oba náhledy.' : 'Tažením porovnáte původní obrázek a WebP.'}
        onPointerDown={event => {
          if (!event.isPrimary || event.button !== 0) return
          event.preventDefault()
          slider.current?.focus({ preventScroll: true })
          event.currentTarget.setPointerCapture(event.pointerId)
          const edge = event.currentTarget.getBoundingClientRect().left + width * split / 100
          drag.current = zoom > 1 && Math.abs(event.clientX - edge) > 22 ? { x: event.clientX - x, y: event.clientY - y } : null
          move(event)
        }}
        onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) move(event) }}>
        {urls.map((url,i) => <div key={url} className="absolute inset-0 overflow-hidden"
          style={{ clipPath: i ? 'inset(0 0 0 ' + split + '%)' : 'inset(0 ' + (100 - split) + '% 0 0)' }}>
          <img alt={i ? 'WebP' : 'Původní'} src={url} draggable={false}
            onLoad={i ? undefined : event => setStart(initialSplit(event.currentTarget))}
            onError={() => setFailed(true)} className="absolute max-w-none"
            style={{ ...layers[i], left: offset(layers[i].width, width, x, fullWidth),
              top: offset(layers[i].height, height, y, fullHeight),
              backgroundImage: checker, backgroundSize: '22px 22px' }} />
        </div>)}
        <input ref={slider} type="range" min="0" max="100" value={split} aria-label="Původní / WebP"
          aria-description="Šipkami posunete dělicí čáru. Při přiblížení posunete oba snímky klávesou Shift a šipkami."
          aria-valuetext={'Původní ' + split + ' %, WebP ' + (100 - split) + ' %'}
          className="peer pointer-events-none absolute inset-0 size-full opacity-0"
          onKeyDown={event => {
            if (!event.shiftKey || zoom === 1 || !event.key.startsWith('Arrow')) return
            event.preventDefault()
            setPan({ x: clamp(x + (event.key === 'ArrowLeft' ? 40 : event.key === 'ArrowRight' ? -40 : 0), limitX),
              y: clamp(y + (event.key === 'ArrowUp' ? 40 : event.key === 'ArrowDown' ? -40 : 0), limitY) })
          }}
          onChange={event => setPosition(event.target.valueAsNumber)} />
        <div className={'absolute inset-y-0 w-0.5 -translate-x-1/2 cursor-ew-resize bg-primary ring-1 ring-card peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2' +
          (split === 0 || split === 100 ? ' opacity-0 hover:opacity-100 peer-focus-visible:opacity-100' : '')}
          style={{ left: split + '%' }}>
          <div className="absolute top-1/2 left-1/2 -translate-1/2 rounded-full border border-border bg-card p-1.5 shadow-sm">
            <ChevronsLeftRight size={18}/>
          </div>
        </div>
      </div>
    </div>
    {failed && <p role="alert">Náhled se nepodařilo zobrazit.</p>}
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <button className="ui-button" aria-pressed={split === 100} onClick={() => setPosition(split === 100 ? start : 100)}>
        {image.input ? 'Vstup' : 'Původní'}</button>
      <div className="flex flex-wrap items-center justify-center gap-2 max-sm:order-last max-sm:w-full">
        <button className="ui-button" disabled={zoom === 1} onClick={() => magnify(zoom / 2)}><ZoomOut size={15}/>Oddálit</button>
        <span className="w-12 text-center tabular-nums">{zoom * 100} %</span>
        <button className="ui-button" disabled={zoom === 8} onClick={() => magnify(zoom * 2)}><ZoomIn size={15}/>Přiblížit</button>
        <button className="ui-button" onClick={() => magnify(1)}><Maximize size={15}/>Přizpůsobit</button>
      </div>
      <button className="ui-button" aria-pressed={split === 0} onClick={() => setPosition(split === 0 ? start : 0)}>WebP</button>
    </div>
    <div className="grid grid-cols-2 items-center gap-3 border-y border-border py-3 text-sm sm:grid-cols-3">
      {[input.metadata,image.currentMetadata].map((meta,i) => <div key={i}>
        <strong>{i ? 'WebP' : (image.input ? 'Vstup' : 'Původní') + ' · ' + format(meta)}</strong>
        <p>{dimensions(meta)} · {bytes(i ? output.size : file.size)}</p>
      </div>)}
      <div className="col-span-2 sm:col-span-1"><Savings before={file.size} after={output.size} /></div>
    </div>
    <div className="flex flex-wrap justify-end gap-2">
      <button className="ui-button" onClick={() => { onClose(); onEdit() }}><PencilLine size={15}/>Otevřít WebP v AXO Editoru</button>
      <button className="ui-button ui-button-primary" onClick={() => downloadImage(output, webpName(image.outputName))}><Download size={15}/>Stáhnout WebP</button>
    </div>
  </dialog>,document.body)
}

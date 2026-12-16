import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Columns2, Download, Maximize, PencilLine, ZoomIn, ZoomOut } from 'lucide-react'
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

export function WebpComparison({ image, onClose, onEdit }: {
  image: WorkspaceImage
  onClose: () => void
  onEdit: () => void
}) {
  const [split, setSplit] = useState(50)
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

  function magnify(next: number) {
    const node = view.current!
    const x = (node.scrollLeft + node.clientWidth / 2) / zoom
    const y = (node.scrollTop + node.clientHeight / 2) / zoom
    setZoom(next)
    requestAnimationFrame(() => node.scrollTo(x * next - node.clientWidth / 2, y * next - node.clientHeight / 2))
  }

  return createPortal(<dialog ref={showDialog} onClose={onClose} aria-label="Porovnání obrázků"
    className="m-auto max-h-[94dvh] w-[94vw] max-w-6xl space-y-3 overflow-auto rounded-lg bg-card p-4 text-foreground backdrop:bg-black/70">
    <div className="flex flex-wrap items-center gap-2">
      <Columns2 size={18}/><h3 className="min-w-0 flex-1 truncate font-semibold">{image.original.name}</h3>
      <button className="ui-button" onClick={onClose}>Zavřít</button>
    </div>
    <div ref={view} className="h-[clamp(14rem,52dvh,46rem)] overflow-auto overscroll-contain rounded border border-border">
      <div className="relative" style={{ width: zoom * 100 + '%', height: zoom * 100 + '%',
        backgroundImage: 'repeating-conic-gradient(var(--muted) 0% 25%,var(--border) 0% 50%)', backgroundSize: '22px 22px' }}>
        {urls.map((url,i) => <img key={url} alt={i ? 'WebP' : 'Původní'} src={url} draggable={false}
          onError={() => setFailed(true)} className="absolute inset-0 size-full object-contain"
          style={{ clipPath: i ? 'inset(0 0 0 ' + split + '%)' : 'inset(0 ' + (100 - split) + '% 0 0)' }} />)}
        <div className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-primary ring-1 ring-card" style={{ left: split + '%' }}>
          <div className="absolute top-1/2 left-1/2 -translate-1/2 rounded-full border border-border bg-card p-1.5"><Columns2 size={16}/></div>
        </div>
        <input aria-hidden="true" tabIndex={-1} type="range" min="0" max="100" value={split}
          className="absolute inset-0 size-full cursor-ew-resize opacity-0" onChange={event => setSplit(event.target.valueAsNumber)} />
      </div>
    </div>
    {failed && <p role="alert">Náhled se nepodařilo zobrazit.</p>}
    <div className="flex flex-wrap items-center justify-center gap-2 text-sm">
      <label className="flex min-w-0 flex-auto items-center gap-2">
        {image.input ? 'Vstup' : 'Původní'}
        <input type="range" aria-label="Původní / WebP" value={split} className="w-0 min-w-16 flex-1"
          onChange={event => setSplit(event.target.valueAsNumber)} />WebP
      </label>
      <button className="ui-button" disabled={zoom === 1} onClick={() => magnify(zoom / 2)}><ZoomOut size={15}/>Oddálit</button>
      <span className="w-12 text-center tabular-nums">{zoom * 100} %</span>
      <button className="ui-button" disabled={zoom === 8} onClick={() => magnify(zoom * 2)}><ZoomIn size={15}/>Přiblížit</button>
      <button className="ui-button" onClick={() => magnify(1)}><Maximize size={15}/>Přizpůsobit</button>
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

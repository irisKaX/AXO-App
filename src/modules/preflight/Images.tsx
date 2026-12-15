import { useEffect, useState } from 'react'
import { type BridgePort, type PageMetadata } from '../../core/bridge/bridge'
import { covers, type SiteAccess } from '../../core/bridge/siteAccess'
import { requestWebImage } from '../../core/bridge/webImageTransfer'
import { identifyAsset, pageAddress } from '../../core/data/identity'

type Image = PageMetadata['images'][number]
type Source = { port?: BridgePort; capture?: string; access: SiteAccess }
const size = (width?: number, height?: number) => width !== undefined && height !== undefined
  ? Math.round(width) + ' × ' + Math.round(height) + ' px' : 'Neověřeno'

function Preview({ image, index, port, capture }: Omit<Source,'access'> & { image: Image; index: number }) {
  const [file, setFile] = useState<{ format: string; bytes: number; base64?: string }>()
  const [failed, fail] = useState(false)
  const inline = /^data:image\/[a-z0-9.+-]+[;,]/i.test(image.url)
  const url = pageAddress(image.url)
  const asset = url && identifyAsset(url, url.hostname)
  const suffix = url?.pathname.match(/\.(avif|gif|jpe?g|png|svg|webp)$/i)?.[1]
  useEffect(() => {
    if (!port || !capture) return
    const controller = new AbortController()
    void requestWebImage(port, capture, index, 'file', controller.signal).then(result => {
      if (!controller.signal.aborted) setFile(result)
    }, () => { if (!controller.signal.aborted) fail(true) })
    return () => controller.abort()
  }, [port, capture, index])
  return <>
    <div className="grid min-h-36 place-items-center rounded-lg border border-border bg-muted p-2 text-muted-foreground">
      {inline && !failed ? <img className="h-40 w-full object-contain" src={image.url} alt={image.alt ?? ''} onError={() => fail(true)} />
        : failed || !capture || !port ? 'Náhled nedostupný'
        : file?.base64 && /^image\/[a-z0-9.+-]+$/i.test(file.format)
          ? <img className="h-40 w-full object-contain" src={'data:' + file.format + ';base64,' + file.base64}
            alt={image.alt ?? ''} onError={() => fail(true)} />
          : file ? 'Náhled nedostupný' : 'Načítání náhledu…'}
    </div>
    <p>{inline ? 'Vložený obrázek' : url?.href || 'Zdroj nedoložen'}{asset?.kind === 'real' && ' · CMS/DAM ID ' + asset.key}</p>
    <p><b>ALT</b> · {image.kind === 'background' ? 'Nepoužije se · pozadí' : image.alt === null ? 'Chybí' :
      image.alt.trim() || 'Prázdný · ověřte, zda jde o dekoraci'}</p>
    <dl className="grid grid-cols-2 gap-2">
      <div><dt>Originál</dt><dd>{size(image.width, image.height)}</dd></div>
      <div><dt>Na stránce</dt><dd>{size(image.renderedWidth, image.renderedHeight)}</dd></div>
      <div><dt>Formát</dt><dd>{file?.format ?? (suffix ? suffix.toUpperCase() + ' (odhad)' : 'Neověřeno')}</dd></div>
      <div><dt>Velikost souboru</dt><dd>{file ? file.bytes.toLocaleString('cs') + ' B' : 'Neověřeno'}</dd></div>
    </dl>
    <p>{image.global ? 'Globální prvek' : 'Obsah'} · {image.visible === undefined ? 'Viditelnost neověřena' : image.visible ? 'Viditelný' : 'Skrytý'}
      {image.loading && ' · loading=' + image.loading}</p>
  </>
}

function priority(image: Image) {
  if (!image.url || (image.kind !== 'background' && image.alt === null)) return 0
  if (!image.width || !image.height || (image.kind !== 'background' && !image.alt?.trim())) return 1
  return 2
}

export function Images({ images, port, capture, access }: Source & { images: Image[] }) {
  const [cursor, select] = useState(0)
  if (!images.length) return <p>V tomto snímku nejsou k dispozici jednotlivé obrázky.</p>
  const ordered = images.map((image,index) => ({ image,index })).sort((a,b) => priority(a.image) - priority(b.image))
  const { image,index } = ordered[cursor] ?? ordered[0]
  const allowed = pageAddress(image.url) && covers(access, image.url) ? capture : undefined
  return <div role="region" aria-label="Obrázky ve snímku" aria-roledescription="karusel" className="space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <button className="ui-button ui-button-sm" disabled={!cursor} onClick={() => select(cursor - 1)}>Předchozí</button>
      <span className="tabular-nums" aria-live="polite">{cursor + 1} / {images.length} · výskyt {index + 1}</span>
      <button className="ui-button ui-button-sm" disabled={cursor >= images.length - 1} onClick={() => select(cursor + 1)}>Další</button>
    </div>
    <Preview key={JSON.stringify([allowed,index])} image={image} index={index} port={port} capture={allowed} />
  </div>
}

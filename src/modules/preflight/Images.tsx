import { useState } from 'react'
import type { PageMetadata } from '../../core/bridge/bridge'
import type { SiteAccess } from '../../core/bridge/siteAccess'
import { Picture, previewSource, usePreview } from './Preview'
import { imageFormat } from '../../core/collector/profile'
import { identifyAsset, pageAddress } from '../../core/data/identity'

type Image = PageMetadata['images'][number]
type Source = { live: boolean; access: SiteAccess }
const size = (width?: number, height?: number) => width !== undefined && height !== undefined
  ? Math.round(width) + ' × ' + Math.round(height) + ' px' : 'Neověřeno'

function Preview({ image, source }: { image: Image; source?: string }) {
  const file = usePreview(source)
  const inline = /^data:image\/[a-z0-9.+-]+[;,]/i.test(image.url)
  const url = pageAddress(image.url)
  const asset = url && identifyAsset(url, url.hostname)
  const { format,certainty } = imageFormat(image.url)
  return <>
    <Picture source={source} file={file} alt={image.alt ?? ''} />
    <p>{inline ? 'Vložený obrázek' : url?.href || 'Zdroj nedoložen'}{asset?.kind === 'real' && ' · CMS/DAM ID ' + asset.key}</p>
    <p><b>ALT</b> · {image.kind === 'background' ? 'Nepoužije se · pozadí' : image.alt === null ? 'Chybí' :
      image.alt.trim() || 'Prázdný · ověřte, zda jde o dekoraci'}</p>
    <dl className="grid grid-cols-2 gap-2">
      <div><dt>Originál</dt><dd>{size(image.width, image.height)}</dd></div>
      <div><dt>Na stránce</dt><dd>{size(image.renderedWidth, image.renderedHeight)}</dd></div>
      <div><dt>Formát</dt><dd>{file?.format ?? (format ? format.toUpperCase() + (certainty === 'guess' ? ' (odhad)' : ' (deklarováno)') : 'Neověřeno')}</dd></div>
      <div><dt>Velikost souboru</dt><dd>{file ? file.bytes.toLocaleString('cs') + ' B' : 'Neověřeno'}</dd></div>
    </dl>
    <p>{image.global ? 'Globální prvek' : 'Obsah'} · {image.visible === undefined ? 'Viditelnost neověřena' : image.visible ? 'Viditelný' : 'Skrytý'}
      {image.failed && ' · načítání selhalo'}{image.responsive && ' · srcset / picture'}
      {image.loading && ' · loading=' + image.loading}</p>
  </>
}

function priority(image: Image) {
  if (image.failed || !image.url || (image.kind !== 'background' && image.alt === null)) return 0
  if (!image.width || !image.height || (image.kind !== 'background' && !image.alt?.trim())) return 1
  return 2
}

export function Images({ images, live, access }: Source & { images: Image[] }) {
  const [cursor, select] = useState(0)
  if (!images.length) return <p>V tomto snímku nejsou k dispozici jednotlivé obrázky.</p>
  const ordered = images.map((image,index) => ({ image,index })).sort((a,b) => priority(a.image) - priority(b.image))
  const { image,index } = ordered[cursor] ?? ordered[0]
  const inline = /^data:image\/[a-z0-9.+-]+[;,]/i.test(image.url)
  const source = live ? (inline ? image.url : previewSource(image.url,access)) : undefined
  return <div role="region" aria-label="Obrázky ve snímku" aria-roledescription="karusel" className="space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <button className="ui-button ui-button-sm" disabled={!cursor} onClick={() => select(cursor - 1)}>Předchozí</button>
      <span className="tabular-nums" aria-live="polite">{cursor + 1} / {images.length} · výskyt {index + 1}</span>
      <button className="ui-button ui-button-sm" disabled={cursor >= images.length - 1} onClick={() => select(cursor + 1)}>Další</button>
    </div>
    <Preview key={index + String(!!source)} image={image} source={source} />
  </div>
}

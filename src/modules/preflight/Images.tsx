import { useState } from 'react'
import type { PageMetadata } from '../../core/bridge/bridge'
import { missingOrigins, type SiteAccess } from '../../core/bridge/siteAccess'
import { AccessNotice } from '../../components/AccessNotice'
import { nativeApp } from '../../core/bridge/bridge'
import { Picture, previewBlock, previewSource, usePreview } from './Preview'
import { imageFormat } from '../../core/collector/profile'
import { identifyAsset, pageAddress } from '../../core/data/identity'
import { StatusDot, Verdict, imageChecks } from './ProfileCard'

type Image = PageMetadata['images'][number]
type Source = { live: boolean; access: SiteAccess }
const size = (width?: number, height?: number) => width !== undefined && height !== undefined
  ? Math.round(width) + ' × ' + Math.round(height) + ' px' : undefined
const inline = (url: string) => /^data:image\/[a-z0-9.+-]+[;,]/i.test(url)

/**
 * #86: statistics of the snapshot that also filter the carousel. #94 P5: Preflight lists only the occurrences with a
 * finding; every image, including hidden, global and CSS backgrounds, is listed in Page Inspector.
 */
const filters: Record<string, (image: Image) => boolean> = {
  'Chybí ALT': image => image.kind !== 'background' && image.alt === null,
  'Prázdný ALT': image => image.kind !== 'background' && image.alt !== null && !image.alt.trim(),
  'Nenačtené': image => !!image.failed || !image.url,
  'Bez zdrojových rozměrů': image => image.kind !== 'background' && (!image.width || !image.height),
}

function original(image: Image) {
  if (image.kind === 'background') return 'Nesbírá se · CSS pozadí'
  return size(image.width, image.height) ?? (image.failed ? 'Neověřeno · obrázek se nenačetl' : !image.url
    ? 'Neověřeno · zdroj nevybrán (lazy)' : 'Neověřeno · obrázek nebyl při sběru načten')
}

function Preview({ image, source, blocked }: { image: Image; source?: string; blocked: string }) {
  const file = usePreview(source)
  const url = pageAddress(image.url)
  const asset = url && identifyAsset(url, url.hostname)
  const { format, certainty } = imageFormat(image.url)
  const unread = !source ? blocked : file === undefined ? 'Načítání…' : file === null ? 'Soubor se nepodařilo načíst.' : ''
  return <>
    <Picture source={source} file={file} alt={image.alt ?? ''} blocked={blocked} />
    <p>{inline(image.url) ? 'Vložený obrázek' : url?.href || 'Zdroj nedoložen'}{asset?.kind === 'real' && ' · CMS/DAM ID ' + asset.key}</p>
    <p><b>ALT</b> · {image.kind === 'background' ? 'Nepoužije se · pozadí' : image.alt === null ? 'Chybí' :
      image.alt.trim() || 'Prázdný · ověřte, zda jde o dekoraci'}</p>
    <dl className="grid grid-cols-2 gap-2">
      <div><dt>Originál</dt><dd>{original(image)}</dd></div>
      <div><dt>Na stránce</dt><dd>{size(image.renderedWidth, image.renderedHeight) ?? 'Neověřeno'}</dd></div>
      <div><dt>Formát</dt><dd>{file?.format ?? (format ? format.toUpperCase() + (certainty === 'guess' ? ' · odhad z URL' : ' · deklarováno')
        : 'Neověřeno') + (unread && certainty !== 'declared' ? ' · ' + unread : '')}</dd></div>
      <div><dt>Velikost souboru</dt><dd>{file ? file.bytes.toLocaleString('cs') + ' B' : 'Neověřeno · ' + (unread || 'soubor nenačten')}</dd></div>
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
  const [chosen, setFilter] = useState<string>()
  if (!images.length) return <div className="space-y-2"><p>V tomto snímku nejsou k dispozici jednotlivé obrázky.</p>
    {imageChecks.map(name => <Verdict key={name} subject={'images:' + name} />)}</div>
  const affected = Object.keys(filters).filter(name => images.some(filters[name]))
  const filter = chosen && affected.includes(chosen) ? chosen : affected[0]
  const summary = <p data-image-occurrences={images.length}>Výskyty obrázků ve snímku · {images.length} · s nálezem · {images.filter(i => affected.some(n => filters[n](i))).length}
    <span className="text-muted-foreground"> · počty jsou výskyty, ne unikátní obrázky; úplný seznam je v Page Inspectoru.</span></p>
  if (!filter) return <div className="space-y-2">{summary}<p>Žádný výskyt obrázku nemá nález.</p>
    {imageChecks.map(name => <Verdict key={name} subject={'images:' + name} />)}</div>
  const listed = images.map((image,index) => ({ image,index })).filter(({ image }) => filters[filter](image))
    .sort((a,b) => priority(a.image) - priority(b.image))
  const current = listed[cursor] ?? listed[0]
  // #86 F2: name the sites whose images need access instead of a bare unavailable preview; never request it unasked.
  const missing = live && nativeApp ? missingOrigins(access, images.filter(i => !inline(i.url) && pageAddress(i.url)).map(i => i.url)) : []
  return <div className="space-y-3">
    {summary}
    <div role="group" aria-label="Výskyty s nálezem · filtr" className="flex flex-wrap gap-1">
      {affected.map(name => {
        const count = images.filter(filters[name]).length
        return <button key={name} type="button" className="ui-button ui-button-sm" aria-pressed={filter === name}
          onClick={() => { setFilter(name); select(0) }}><StatusDot subject={'images:' + name} />{name} · {count} {count === 1 ? 'výskyt' : count < 5 ? 'výskyty' : 'výskytů'}</button>
      })}
    </div>
    {/* #86: the explanation of a problem sits at the statistic of the same images, not in a separate list. */}
    {imageChecks.filter(name => !affected.includes(name) || name === filter).map(name => <Verdict key={name} subject={'images:' + name}
      value={'Počet ve snímku · ' + images.filter(filters[name]).length} />)}
    <AccessNotice access={access} origins={missing}>Náhled, formát a velikost souborů obrázků z jiných webů vyžadují přístup. Bez přístupu:</AccessNotice>
    {!current ? <p>Filtru neodpovídá žádný obrázek.</p> : (() => {
      const { image, index } = current
      const source = live ? (inline(image.url) ? image.url : previewSource(image.url,access)) : undefined
      return <div role="region" aria-label="Obrázky ve snímku" aria-roledescription="karusel" className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button className="ui-button ui-button-sm" disabled={!cursor} onClick={() => select(cursor - 1)}>Předchozí</button>
          <span className="tabular-nums" aria-live="polite">{Math.min(cursor, listed.length - 1) + 1} / {listed.length} · výskyt {index + 1}</span>
          <button className="ui-button ui-button-sm" disabled={cursor >= listed.length - 1} onClick={() => select(cursor + 1)}>Další</button>
        </div>
        <Preview key={index + String(source)} image={image} source={source} blocked={previewBlock(image.url, access, live)} />
      </div>
    })()}
  </div>
}

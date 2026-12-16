import { useCallback, useState } from 'react'
import type { PageMetadata } from '../../core/bridge/bridge'
import type { SiteAccess } from '../../core/bridge/siteAccess'
import { AccessNotice } from '../../components/AccessNotice'
import { Picture, previewSource, usePreview, type BridgeRead } from './Preview'
import { imageFormat } from '../../core/collector/profile'
import { identifyAsset, pageAddress } from '../../core/data/identity'
import { Filters } from './Check'

type Image = PageMetadata['images'][number]
/** `read`: the capture's image by index through Data Bridge, for origins this page has no access to (#86 F2). */
type Source = { live: boolean; access: SiteAccess; read?: (index: number, signal: AbortSignal) => ReturnType<BridgeRead> }

function size(image: Image, original: boolean) {
  const [width, height] = original ? [image.width, image.height] : [image.renderedWidth, image.renderedHeight]
  if (width !== undefined && height !== undefined) return Math.round(width) + ' × ' + Math.round(height) + ' px'
  if (original && image.kind === 'background') return 'Neověřeno · u CSS pozadí se zdrojové rozměry nesbírají'
  if (original && image.loading === 'lazy') return 'Neověřeno · lazy obrázek ještě nebyl načten'
  return 'Neověřeno · prohlížeč rozměry neuvedl'
}

function Preview({ image, index, live, access, read }: Source & { image: Image; index: number }) {
  const inline = /^data:image\/[a-z0-9.+-]+[;,]/i.test(image.url)
  const source = live ? (inline ? image.url : previewSource(image.url, access)) : undefined
  // Same-origin or granted images load in this page; any other through Data Bridge, as in the gallery.
  const bridge = useCallback<BridgeRead>(signal => read!(index, signal), [read, index])
  const state = usePreview(source, !source && live && read && image.url ? bridge : undefined)
  const { file } = state
  const url = pageAddress(image.url)
  const asset = url && identifyAsset(url, url.hostname)
  const { format, certainty } = imageFormat(image.url)
  return <>
    <Picture state={state} requested={!!source || (live && !!read && !!image.url)} alt={image.alt ?? ''}
      unavailable={!image.url ? 'Zdroj obrázku není doložen.' : undefined} />
    {state.access && <AccessNotice access={access} origins={[state.access]}>Pro náhled, formát a velikost povolte přístup k</AccessNotice>}
    <p>{inline ? 'Vložený obrázek' : url?.href || 'Zdroj nedoložen'}{asset?.kind === 'real' && ' · CMS/DAM ID ' + asset.key}</p>
    <p><b>ALT</b> · {image.kind === 'background' ? 'Nepoužije se · pozadí' : image.alt === null ? 'Chybí' :
      image.alt.trim() || 'Prázdný · ověřte, zda jde o dekoraci'}</p>
    <dl className="grid grid-cols-2 gap-2">
      <div><dt>Originál</dt><dd>{size(image, true)}</dd></div>
      <div><dt>Na stránce</dt><dd>{size(image, false)}</dd></div>
      <div><dt>Formát</dt><dd>{file?.format ?? (format ? format.toUpperCase() + (certainty === 'guess' ? ' · odhad z URL' : ' · deklarováno v URL') : 'Neověřeno')}</dd></div>
      <div><dt>Velikost souboru</dt><dd>{file ? file.bytes.toLocaleString('cs') + ' B' : 'Neověřeno · soubor nebyl načten'}</dd></div>
    </dl>
    <p>{image.global ? 'Globální prvek' : 'Obsah'} · {image.visible === undefined ? 'Viditelnost neověřena' : image.visible ? 'Viditelný' : 'Skrytý'}
      {image.failed && ' · načítání selhalo'}{image.responsive && ' · srcset / picture'}
      {image.loading && ' · loading=' + image.loading}</p>
  </>
}

const groups = {
  'Problémy': (i: Image) => i.failed || !i.url || (i.kind !== 'background' && i.alt === null),
  'Chybí ALT': (i: Image) => i.kind !== 'background' && i.alt === null,
  'Prázdný ALT': (i: Image) => i.kind !== 'background' && i.alt !== null && !i.alt.trim(),
  'Nenačtené': (i: Image) => !!i.failed,
  'Bez rozměrů': (i: Image) => !i.width || !i.height,
  'Skryté': (i: Image) => i.visible === false,
  'Globální': (i: Image) => !!i.global,
}
type Group = keyof typeof groups | 'Obsah' | 'Vše'

function priority(image: Image) {
  if (groups['Problémy'](image)) return 0
  if (!image.width || !image.height || (image.kind !== 'background' && !image.alt?.trim())) return 1
  return 2
}

export function Images({ images, ...source }: Source & { images: Image[] }) {
  const [group, setGroup] = useState<Group>('Obsah')
  const [cursor, select] = useState(0)
  if (!images.length) return <p>V tomto snímku nejsou k dispozici jednotlivé obrázky.</p>
  const match = (i: Image) => group === 'Vše' ? true : group === 'Obsah' ? !i.global && i.visible !== false : groups[group](i)
  const counts = Object.fromEntries((['Obsah','Vše',...Object.keys(groups)] as Group[]).map(g => [g,
    images.filter(i => g === 'Vše' || (g === 'Obsah' ? !i.global && i.visible !== false : groups[g as keyof typeof groups](i))).length]))
  const ordered = images.map((image,index) => ({ image,index })).filter(({ image }) => match(image))
    .sort((a,b) => priority(a.image) - priority(b.image))
  const current = ordered[Math.min(cursor, ordered.length - 1)]
  return <div className="space-y-2">
    <Filters label="Obrázky" value={group} counts={counts} onChange={g => { setGroup(g as Group); select(0) }} />
    {!current ? <p>Žádný obrázek v tomto výběru.</p>
      : <div role="region" aria-label="Obrázky ve snímku" aria-roledescription="karusel" className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button className="ui-button ui-button-sm" disabled={!cursor} onClick={() => select(cursor - 1)}>Předchozí</button>
          <span className="tabular-nums" aria-live="polite">{Math.min(cursor, ordered.length - 1) + 1} / {ordered.length} · výskyt {current.index + 1}</span>
          <button className="ui-button ui-button-sm" disabled={cursor >= ordered.length - 1} onClick={() => select(cursor + 1)}>Další</button>
        </div>
        <Preview key={current.index} image={current.image} index={current.index} {...source} />
      </div>}
  </div>
}

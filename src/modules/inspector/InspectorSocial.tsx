import { useState, type ReactNode } from 'react'
import type { PageCaptureProps } from '../../components/PageCapture'
import { covers } from '../../core/bridge/siteAccess'
import type { Collection } from '../../core/collector/collector'
import { Download, ExternalLink } from 'lucide-react'
import { downloadImage } from '../../core/services/webp'
import { ImageLightbox } from '../../tools/images/ImageLightbox'
import { CopyIcon } from './InspectorMetadata'
import { useSectionSummary } from './summary'

const basic = ['og:title', 'og:description', 'og:image', 'og:url', 'og:type']
const names: Record<string, string> = { 'og:title': 'Titulek', 'og:description': 'Popis', 'og:type': 'Typ', 'og:url': 'Adresa stránky', 'og:image': 'Obrázek',
  'og:image:alt': 'Popis obrázku', 'og:image:width': 'Šířka obrázku', 'og:image:height': 'Výška obrázku', 'og:site_name': 'Název webu', 'og:locale': 'Jazyk' }
const platforms = { facebook: 'Facebook', linkedin: 'LinkedIn', x: 'X', whatsapp: 'WhatsApp' }
type Platform = keyof typeof platforms
const host = (address: string) => { try { return new URL(address).host } catch { return address } }

/**
 * Social (#57, #94 I10 Basic UI): the Open Graph values in the Metadata style (Czech label over the OG name and length,
 * value, copy), and on the right an indicative share preview per platform with the image's zoom, download and original.
 * X reads Twitter Card values first; AXO collects Open Graph only, so its preview shows the Open Graph fallback.
 */
export function InspectorSocial({ data, page }: { data: Pick<Collection, 'openGraph' | 'url'>; page: PageCaptureProps }) {
  const present = new Set(data.openGraph.map(p => p.name.toLowerCase()))
  const missing = basic.filter(name => !present.has(name))
  const [size, setSize] = useState<{ width: number; height: number }>()
  useSectionSummary(data.openGraph.length ? 'Open Graph · ' + data.openGraph.length : '')
  return <div className="ledger" data-social="">
    <div className="min-w-0">
      {data.openGraph.length ? <dl>
        {data.openGraph.map((p, i) => { const name = p.name.toLowerCase(), first = data.openGraph.findIndex(t => t.name.toLowerCase() === name) === i
          const value = p.content || (p.invalid ? 'Uvedeno · není absolutní webová adresa (http/https)' : '')
          const mono = /url|image$|type|locale/.test(name)
          return <div key={i} className="ledger-row" {...(first ? { 'data-field': name } : {})}>
            <dt><span className="font-semibold">{names[name] ?? p.name}</span>
              <span className="block font-mono text-xs text-muted-foreground">{p.name}{p.content && !mono ? ` · ${[...p.content].length} zn.` : ''}</span></dt>
            <dd className="min-w-0"><span className="flex items-start gap-3">
              <span className={'min-w-0 flex-1 [overflow-wrap:anywhere] ' + (mono ? 'font-mono text-xs leading-6' : name === 'og:title' ? 'text-base font-semibold' : 'text-[15px]')}>{value || 'prázdné'}</span>
              <CopyIcon label={p.name} value={p.content} /></span>
              {name === 'og:image' && first && size && <span className="block font-mono text-xs text-muted-foreground">{size.width} × {size.height} px</span>}</dd>
          </div> })}
      </dl> : <p>Stránka neuvádí žádné značky Open Graph.</p>}
      {data.openGraph.length > 0 && missing.length > 0 && <p className="pt-3 text-sm">Chybí · {missing.join(', ')}</p>}
    </div>
    <SharePanel data={data} page={page} onSize={setSize} />
  </div>
}

function SharePanel({ data, page, onSize }: { data: Pick<Collection, 'openGraph' | 'url'>; page: PageCaptureProps; onSize: (size: { width: number; height: number }) => void }) {
  const [platform, setPlatform] = useState<Platform>('facebook')
  const [failed, setFailed] = useState<string>()
  const [status, setStatus] = useState('')
  const field = (name: string) => data.openGraph.find(p => p.name.toLowerCase() === 'og:' + name)?.content
  const tag = data.openGraph.find(p => p.name.toLowerCase() === 'og:image')
  const image = tag?.content
  if (!data.openGraph.length) return <aside className="ledger-side"><p>Náhled sdílení není dostupný.</p></aside>
  const web = !!image && /^https?:\/\//i.test(image)
  // Only from origins the user already granted; no new access (#57).
  const shown = web && tag?.exact !== false && covers(page.access, image!) && failed !== image
  const reason = tag?.invalid ? 'og:image je uveden, ale není absolutní webová adresa (http/https).' : !image ? 'og:image není uveden.'
    : !web ? 'og:image není platná webová adresa.' : tag?.exact === false ? 'Adresa obrázku obsahuje parametry, které AXO z bezpečnosti nenačítá.'
    : failed === image ? 'Obrázek og:image se nepodařilo načíst.' : 'Obrázek z ' + host(image) + ' nelze zobrazit bez přístupu k webu.'
  const title = field('title') || 'og:title chybí', description = field('description') || 'og:description chybí', site = host(field('url') || data.url)
  const picture = shown ? <ImageLightbox src={image!} label="og:image"><img loading="lazy" referrerPolicy="no-referrer" src={image} alt="" className="share-image" onError={() => setFailed(image)}
    onLoad={e => onSize({ width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })} /></ImageLightbox>
    : <p className="share-image grid place-items-center p-4 text-center text-sm text-muted-foreground" data-image-missing={!image ? 'missing' : failed === image ? 'failed' : 'blocked'}>{reason}</p>
  async function download() {
    try {
      const response = await fetch(image!, { referrerPolicy: 'no-referrer' })
      if (!response.ok) throw new Error()
      const name = new URL(image!).pathname.split('/').pop() || 'og-image'
      downloadImage(await response.blob(), name)
      setStatus('')
    } catch { setStatus('Obrázek se nepodařilo stáhnout.') }
  }
  return <aside className="ledger-side share-panel" aria-label="Orientační náhled sdílení">
    <p className="text-sm text-muted-foreground">Orientační náhled sdílení</p>
    <span className="segmented share-tabs" role="group" aria-label="Sociální síť">
      {(Object.keys(platforms) as Platform[]).map(p => <button key={p} type="button" aria-pressed={platform === p} onClick={() => setPlatform(p)}>{platforms[p]}</button>)}
    </span>
    <figure className={'share-card share-' + platform} data-platform={platform}>
      {platform === 'whatsapp' ? <div className="flex gap-3 p-2">{shown ? <img src={image} alt="" referrerPolicy="no-referrer" className="size-20 flex-none rounded object-cover" /> : null}
        <span className="min-w-0"><b className="line-clamp-2 text-sm">{title}</b><span className="line-clamp-2 text-xs text-muted-foreground">{description}</span>
          <span className="block text-xs text-muted-foreground">{site}</span></span></div>
        : <>{platform === 'x' ? <div className="relative">{picture}<span className="share-x-host">{site}</span></div> : picture}
          <figcaption className="space-y-0.5 p-3">
            {platform === 'facebook' && <small className="block uppercase text-muted-foreground">{site}</small>}
            <b className={(platform === 'x' ? 'block text-sm font-normal' : 'line-clamp-2')}>{title}</b>
            {platform === 'facebook' && <span className="line-clamp-1 text-sm text-muted-foreground">{description}</span>}
            {platform === 'linkedin' && <small className="block text-muted-foreground">{site}</small>}
          </figcaption></>}
    </figure>
    {platform === 'x' && <p className="text-xs text-muted-foreground">X čte nejdřív značky Twitter Card; AXO sbírá Open Graph, náhled proto ukazuje náhradní hodnoty og:*.</p>}
    <div className="flex flex-wrap justify-end gap-2">
      <button type="button" className="ui-button ui-button-sm" disabled={!shown} onClick={() => void download()}><Download className="size-4" aria-hidden />Stáhnout</button>
      {web ? <a className="ui-button ui-button-sm" href={image} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-4" aria-hidden />Otevřít originál</a>
        : <button type="button" className="ui-button ui-button-sm" disabled><ExternalLink className="size-4" aria-hidden />Otevřít originál</button>}
    </div>
    {status && <p role="status" className="text-xs">{status}</p>}
    <p className="text-xs text-muted-foreground">Podoba se na jednotlivých sociálních sítích liší a mění.</p>
  </aside>
}

export function SocialPreview({ data, page, preview }: { preview?: ReactNode; data: Pick<Collection, 'openGraph' | 'url'>; page: PageCaptureProps }) {
  const field = (name: string) => data.openGraph.find(p => p.name.toLowerCase() === 'og:' + name)?.content
  const tag = data.openGraph.find(p => p.name.toLowerCase() === 'og:image')
  const image = tag?.content
  const [failed, setFailed] = useState<string>()
  if (!data.openGraph.length) return <p>Náhled sdílení není dostupný.</p>
  const web = image && /^https?:\/\//i.test(image)
  // Only from origins the user already granted; no new access (#57).
  const shown = web && tag?.exact !== false && covers(page.access, image) && failed !== image
  const host = (address: string) => { try { return new URL(address).host } catch { return address } }
  return <figure className="min-w-0 space-y-1" aria-label="Náhled sdílení">
    <div className="overflow-hidden rounded border">
      {preview ?? (shown ? <img loading="lazy" referrerPolicy="no-referrer" src={image} alt="" className="block w-full" onError={() => setFailed(image)} />
        : <p className="border-b p-3 text-sm">{tag?.invalid ? 'og:image je uveden, ale není absolutní webová adresa (http/https). Sdílecí robot ji nemusí načíst.'
          : !image ? 'og:image není uveden.' : !web ? 'og:image není platná webová adresa.'
          : tag?.exact === false ? 'Adresa obrázku obsahuje parametry, které AXO z bezpečnosti nenačítá. Náhled je dostupný jen pro veřejnou adresu bez nich.'
          : failed === image ? 'Obrázek og:image se nepodařilo načíst.' : 'Obrázek z ' + host(image) + ' nelze zobrazit bez přístupu k webu.'}</p>)}
      <div className="space-y-1 p-3">
        <small>{host(field('url') || data.url)}</small>
        <p className="font-semibold">{field('title') || 'og:title chybí'}</p>
        <p>{field('description') || 'og:description chybí'}</p>
      </div>
    </div>
    <figcaption className="text-sm">Orientační náhled; podoba se na jednotlivých sociálních sítích liší.</figcaption>
  </figure>
}

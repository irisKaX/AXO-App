import { useState, type ReactNode } from 'react'
import type { PageCaptureProps } from '../../components/PageCapture'
import { covers } from '../../core/bridge/siteAccess'
import type { Collection } from '../../core/collector/collector'

const basic = ['og:title', 'og:description', 'og:image', 'og:url', 'og:type']

/** Social (#57, #94 I10): all Open Graph values in a grid, next to an indicative share preview (shared with Preflight). */
export function InspectorSocial({ data, page }: { data: Pick<Collection, 'openGraph' | 'url'>; page: PageCaptureProps }) {
  const present = new Set(data.openGraph.map(p => p.name.toLowerCase()))
  const missing = basic.filter(name => !present.has(name))
  return <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
    <div className="min-w-0 space-y-2">
      <h3 className="font-semibold">Open Graph · {data.openGraph.length}</h3>
      {data.openGraph.length ? <dl className="grid grid-cols-[minmax(6rem,auto)_minmax(0,1fr)] gap-x-4 gap-y-1">
        {data.openGraph.map((p, i) => <div key={i} className="contents">
          <dt className="font-semibold" {...(data.openGraph.findIndex(t => t.name.toLowerCase() === p.name.toLowerCase()) === i ? { 'data-field': p.name.toLowerCase() } : {})}>{p.name}</dt><dd className="[overflow-wrap:anywhere]">{p.content || (p.invalid ? 'Uvedeno · není absolutní webová adresa (http/https)' : 'prázdné')}</dd></div>)}
      </dl> : <p>Stránka neuvádí žádné značky Open Graph.</p>}
      {data.openGraph.length > 0 && missing.length > 0 && <p>Chybí · {missing.join(', ')}</p>}
    </div>
    <SocialPreview data={data} page={page} />
  </div>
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

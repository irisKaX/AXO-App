import { useState } from 'react'
import type { PageCaptureProps } from '../../components/PageCapture'
import { pageAddress } from '../../core/data/identity'
import { covers } from '../../core/bridge/siteAccess'
import type { Collection } from '../../core/collector/collector'

const basic = ['og:title', 'og:description', 'og:image', 'og:url', 'og:type']

/** Social (#57): all Open Graph values in a grid, next to an indicative share preview. */
export function InspectorSocial({ data, page }: { data: Pick<Collection, 'openGraph' | 'url'>; page: PageCaptureProps }) {
  const present = new Set(data.openGraph.map(p => p.name.toLowerCase()))
  const missing = basic.filter(name => !present.has(name))
  return <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
    <div className="min-w-0 space-y-2">
      <h3 className="font-semibold">Open Graph · {data.openGraph.length}</h3>
      {data.openGraph.length ? <dl className="grid grid-cols-[minmax(6rem,auto)_minmax(0,1fr)] gap-x-4 gap-y-1">
        {data.openGraph.map((p, i) => <div key={i} className="contents">
          <dt className="font-semibold">{p.name}</dt><dd className="[overflow-wrap:anywhere]">{p.content || 'prázdné'}</dd></div>)}
      </dl> : <p>Stránka neuvádí žádné značky Open Graph.</p>}
      {data.openGraph.length > 0 && missing.length > 0 && <p>Chybí · {missing.join(', ')}</p>}
    </div>
    <SocialPreview data={data} page={page} />
  </div>
}

export function SocialPreview({ data, page, profile }: { profile?: boolean; data: Pick<Collection, 'openGraph' | 'url'>; page: PageCaptureProps }) {
  const field = (name: string) => data.openGraph.find(p => p.name.toLowerCase() === 'og:' + name)?.content
  const image = profile ? pageAddress(field('image') ?? '')?.href : field('image')
  const [failed, setFailed] = useState<string>()
  const [size, setSize] = useState<string>()
  if (!data.openGraph.length) return <p>Náhled sdílení není dostupný.</p>
  const web = image && /^https?:\/\//i.test(image)
  // Only from origins the user already granted; no new access (#57).
  const shown = web && covers(page.access, image) && failed !== image
  const host = (address: string) => { try { return new URL(address).host } catch { return address } }
  const declared = field('image:width') && field('image:height') ? field('image:width') + ' × ' + field('image:height') + ' px' : undefined
  return <figure className="min-w-0 space-y-1" aria-label="Náhled sdílení">
    <div className="overflow-hidden rounded border border-border">
      {shown ? <img loading="lazy" referrerPolicy="no-referrer" src={image} alt="" crossOrigin={profile ? 'anonymous' : undefined}
          className={profile ? 'block h-44 w-full bg-muted object-contain' : 'block w-full'}
          onLoad={profile ? e => setSize(e.currentTarget.naturalWidth + ' × ' + e.currentTarget.naturalHeight + ' px') : undefined} onError={() => setFailed(image)} />
        : <p className="border-b border-border p-3 text-sm">{!image ? 'og:image není uveden.' : !web ? 'og:image není platná webová adresa.'
          : failed === image ? 'Obrázek og:image se nepodařilo načíst.' : 'Obrázek z ' + host(image) + ' nelze zobrazit bez přístupu k webu.'}</p>}
      <div className="space-y-1 p-3">
        <small>{host(field('url') || data.url)}</small>
        <p className="font-semibold">{field('title') || 'og:title chybí'}</p>
        <p>{field('description') || 'og:description chybí'}</p>
      </div>
    </div>
    <figcaption className="text-sm">Orientační náhled sdílení. Podoba se na jednotlivých sociálních sítích liší.</figcaption>
    {profile && <>
      <p>og:url · {pageAddress(field('url') ?? '')?.href || 'Nedoloženo'}</p>
      <p>og:image · {image || 'Nedoloženo'}</p>
      <p>Načteno v AXO · {shown && size ? size : 'Neověřeno'}{declared && ' · uvedeno v OG ' + declared}</p>
    </>}
  </figure>
}

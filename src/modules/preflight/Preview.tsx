import { useEffect, useState } from 'react'
import { readImage } from '../../../extension/webImages.js'
import { nativeApp } from '../../core/bridge/bridge'
import { covers, type SiteAccess } from '../../core/bridge/siteAccess'
import { pageAddress } from '../../core/data/identity'
import type { Collection } from '../../core/collector/collector'
import type { PageCaptureProps } from '../../components/PageCapture'
import type { Finding } from './rules'
import { SocialPreview } from '../inspector/InspectorSocial'

// Only use an exact URL from this live read. Stored asset records may describe other renditions.
// Calling the shared bounded reader in the native page allows cancellation on slide change.
export function previewSource(url: string | undefined, access: SiteAccess) {
  if (!nativeApp || !url || !access.managed || !covers(access,url)) return
  const address = pageAddress(url)
  if (!address) return
  const original = new URL(url)
  if (!original.username && !original.password) return url
}

export function usePreview(source?: string) {
  const [file, setFile] = useState<Awaited<ReturnType<typeof readImage>> | null>()
  useEffect(() => {
    if (!source) return
    const controller = new AbortController()
    void readImage(source,'file',controller.signal,'error').then(result => {
      if (!controller.signal.aborted) setFile(result)
    }, () => { if (!controller.signal.aborted) setFile(null) })
    return () => controller.abort()
  }, [source])
  return file
}

export function Picture({ source, file, alt = '', onSize }: {
  source?: string; file: ReturnType<typeof usePreview>; alt?: string; onSize?: (width: number,height: number) => void
}) {
  const [failed, fail] = useState(false)
  const src = file?.base64 && /^image\/[a-z0-9.+-]+$/i.test(file.format) ? 'data:' + file.format + ';base64,' + file.base64 : undefined
  return <div className="grid min-h-36 place-items-center rounded-lg border border-border bg-muted p-2 text-muted-foreground">
    {failed || !source || file === null ? 'Náhled nedostupný'
      : src ? <img className="h-40 w-full object-contain" src={src} alt={alt} onError={() => fail(true)}
          onLoad={e => onSize?.(e.currentTarget.naturalWidth,e.currentTarget.naturalHeight)} />
        : file ? 'Náhled nedostupný' : 'Načítání náhledu…'}
  </div>
}

function Cover({ source, onSize }: { source?: string; onSize: (w: number,h: number) => void }) {
  const file = usePreview(source)
  return <Picture source={source} file={file} onSize={onSize} />
}

type SocialData = Pick<Collection,'openGraph' | 'url'>
export function useSocial(data: SocialData | undefined, page: PageCaptureProps, live: boolean) {
  const [size, setSize] = useState<{ data: SocialData; width: number; height: number; access: SiteAccess }>()
  const tags = data?.openGraph ?? []
  const index = tags.findIndex(p => p.name.toLowerCase() === 'og:image')
  const image = tags[index]
  const source = live && image && 'exact' in image && image.exact === true ? previewSource(image.content, page.access) : undefined
  // Width/height belong to the preceding og:image only.
  const next = tags.findIndex((p,i) => i > index && p.name.toLowerCase() === 'og:image')
  const fields = index < 0 ? [] : tags.slice(index+1,next < 0 ? tags.length : next)
  const width = fields.find(p => p.name.toLowerCase() === 'og:image:width')?.content
  const height = fields.find(p => p.name.toLowerCase() === 'og:image:height')?.content
  const current = source && size?.data === data && size?.access === page.access ? size : undefined
  const conflict = current && ((width && Number(width) !== current.width) || (height && Number(height) !== current.height))
  const measured = current ? current.width + ' × ' + current.height + ' px' : 'Neověřeno'
  const declared = width || height ? ' · deklarováno ' + (width || '?') + ' × ' + (height || '?') + ' px' : ''
  const findings: Finding[] = image?.content ? [{
    section:'Social', category:'Social', title:'Načtení obrázku v AXO', status:conflict ? 'Varování' : current ? 'V pořádku' : 'Neověřeno',
    evidence:measured + declared, reason:conflict ? 'Rozměry neodpovídají značkám OG.' : 'Načtení v AXO nedokládá přístup sociálních sítí.',
    advice:conflict ? 'Sjednoťte rozměry s použitým obrázkem.' : 'Ověřte obrázek z veřejné adresy.',
  }] : []
  const content = data && <>
    <SocialPreview data={data} page={page} preview={<Cover key={source} source={source}
      onSize={(width,height) => setSize({ data,width,height,access:page.access })} />} />
    <p>og:url · {pageAddress(tags.find(p => p.name.toLowerCase() === 'og:url')?.content ?? '')?.href || 'Nedoloženo'}</p>
    <p>og:image · {pageAddress(image?.content ?? '')?.href || 'Nedoloženo'}{declared}</p>
    {image && <p>Načteno v AXO · {measured}</p>}
  </>
  return { findings,content }
}

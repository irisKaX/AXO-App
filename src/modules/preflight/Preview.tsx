import { useEffect, useState } from 'react'
import { readImage } from '../../../extension/webImages.js'
import { nativeApp } from '../../core/bridge/bridge'
import { covers, missingOrigins, type SiteAccess } from '../../core/bridge/siteAccess'
import { AccessNotice } from '../../components/AccessNotice'
import { pageAddress } from '../../core/data/identity'
import type { Collection } from '../../core/collector/collector'
import type { PageCaptureProps } from '../../components/PageCapture'
import type { Finding } from './rules'
import { SocialPreview } from '../inspector/InspectorSocial'
import { Mark, Verdict } from './ProfileCard'

// Only use an exact URL from this live read. Stored asset records may describe other renditions.
// Calling the shared bounded reader in the native page allows cancellation on slide change.
export function previewSource(url: string | undefined, access: SiteAccess) {
  if (!nativeApp || !url || !access.managed || !covers(access,url)) return
  const address = pageAddress(url)
  if (!address) return
  const original = new URL(url)
  if (!original.username && !original.password) return url
}

/** #86 F2: why `previewSource` gave no address, stated instead of a bare „Náhled nedostupný“. */
export function previewBlock(url: string | undefined, access: SiteAccess, live: boolean) {
  if (!live) return 'Náhled se načítá jen z aktuálního snímku otevřené karty.'
  if (!nativeApp) return 'Náhled vyžaduje nativní AXO s Data Bridge.'
  const address = url ? pageAddress(url) : undefined
  if (!address) return url ? 'Zdroj není webová adresa.' : 'Zdroj obrázku není doložen.'
  if (access.managed && !covers(access, url!)) return 'Chybí přístup k webu ' + address.host + '.'
  return 'Adresa obsahuje přihlašovací údaje, náhled se nenačítá.'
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

export function Picture({ source, file, alt = '', onSize, blocked }: {
  source?: string; file: ReturnType<typeof usePreview>; alt?: string; onSize?: (width: number,height: number) => void; blocked?: string
}) {
  const [failed, fail] = useState(false)
  const src = file?.base64 && /^image\/[a-z0-9.+-]+$/i.test(file.format) ? 'data:' + file.format + ';base64,' + file.base64 : undefined
  return <div className="grid min-h-36 place-items-center rounded-lg border border-border bg-muted p-2 text-center text-muted-foreground">
    {!source ? 'Náhled nedostupný · ' + (blocked ?? 'zdroj nelze načíst.')
      : failed || file === null ? 'Náhled nedostupný · web obrázku načtení odmítl nebo obrázek neexistuje.'
      : src ? <img className="h-40 w-full object-contain" src={src} alt={alt} onError={() => fail(true)}
          onLoad={e => onSize?.(e.currentTarget.naturalWidth,e.currentTarget.naturalHeight)} />
        : file ? 'Náhled nedostupný · odpověď není podporovaný obrázek.' : 'Načítání náhledu…'}
  </div>
}

function Cover({ source, onSize, blocked }: { source?: string; onSize: (w: number,h: number) => void; blocked?: string }) {
  const file = usePreview(source)
  return <Picture source={source} file={file} onSize={onSize} blocked={blocked} />
}

type SocialData = Pick<Collection,'openGraph' | 'url'>
export function useSocial(data: SocialData | undefined, page: PageCaptureProps, live: boolean) {
  const [size, setSize] = useState<{ data: SocialData; width: number; height: number; access: SiteAccess }>()
  const tags = data?.openGraph ?? []
  const index = tags.findIndex(p => p.name.toLowerCase() === 'og:image')
  const image = tags[index]
  const exact = image?.exact === true
  const source = live && image && exact ? previewSource(image.content, page.access) : undefined
  const blocked = image?.content && !source ? !live || exact ? previewBlock(image.content, page.access, live) : image.exact === false
    ? 'Adresa obsahuje chráněné nebo neznámé údaje. Použijte veřejnou adresu obrázku.'
    : 'Snímek pochází ze starší verze AXO, která adresu obrázku ukládala bez parametrů. Spusťte kontrolu znovu.' : undefined
  const missing = live && image && exact ? missingOrigins(page.access, [image.content]) : []
  // Width/height belong to the preceding og:image only.
  const next = tags.findIndex((p,i) => i > index && p.name.toLowerCase() === 'og:image')
  const fields = index < 0 ? [] : tags.slice(index+1,next < 0 ? tags.length : next)
  const width = fields.find(p => p.name.toLowerCase() === 'og:image:width')?.content
  const height = fields.find(p => p.name.toLowerCase() === 'og:image:height')?.content
  const current = source && size?.data === data && size?.access === page.access ? size : undefined
  const conflict = current && ((width && Number(width) !== current.width) || (height && Number(height) !== current.height))
  const measured = current ? current.width + ' × ' + current.height + ' px' : ''
  const declared = width || height ? 'deklarováno ' + (width || '?') + ' × ' + (height || '?') + ' px' : ''
  const findings: Finding[] = image?.content ? [{
    section:'Social', category:'Social', title:'Načtení obrázku v AXO', status:conflict ? 'Varování' : current ? 'V pořádku' : 'Neověřeno',
    subject:'og:image', ...(!current && missing.length ? { basis:'noAccess' as const } : {}),
    evidence:[measured && 'načteno ' + measured, declared].filter(Boolean).join(' · ') || 'Obrázek se nenačetl, rozměry nejsou známé.', reason:conflict ? 'Rozměry neodpovídají značkám OG.' : !current && blocked ? blocked : 'Načtení v AXO nedokládá přístup sociálních sítí.',
    advice:conflict ? 'Sjednoťte rozměry s použitým obrázkem.' : 'Ověřte obrázek z veřejné adresy.',
  }] : []
  const content = data && <>
    <SocialPreview data={data} page={page} preview={<Cover key={source} source={source} blocked={blocked}
      onSize={(width,height) => setSize({ data,width,height,access:page.access })} />} />
    <AccessNotice access={page.access} origins={missing}>Náhled og:image vyžaduje přístup k webu</AccessNotice>
    {/* #86: each Open Graph value with its own checks; no separate list of the same values. */}
    <dl className="space-y-2">
      {(['og:title','og:description','og:url','og:image'] as const).map(key => {
        const value = tags.find(p => p.name.toLowerCase() === key)?.content ?? ''
        return <div key={key}>
          <dt className="flex items-center gap-2 font-semibold">{key}<Mark subject={key} /></dt>
          {/* The title and description are read in the preview above; here only their length and result. */}
          <dd>{(key === 'og:url' || key === 'og:image' ? tags.find(p => p.name.toLowerCase() === key)?.invalid ? 'Uvedeno · není absolutní webová adresa'
            : value && (pageAddress(value)?.href || 'Není absolutní webová adresa')
            : value && [...value].length + ' znaků · text v náhledu výše') || 'Značka chybí'}
            {key === 'og:image' && [declared, measured && 'načteno v AXO ' + measured].filter(Boolean).map(t => ' · ' + t).join('')}</dd>
          <Verdict subject={key} label={key} value={value} />
        </div>
      })}
    </dl>
  </>
  return { findings,content }
}

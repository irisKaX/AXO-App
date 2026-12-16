import { useEffect, useState } from 'react'
import { readImage } from '../../../extension/webImages.js'
import { nativeApp } from '../../core/bridge/bridge'
import { covers, type SiteAccess } from '../../core/bridge/siteAccess'
import { pageAddress } from '../../core/data/identity'
import type { Collection } from '../../core/collector/collector'
import type { PageCaptureProps } from '../../components/PageCapture'
import type { Finding } from './rules'
import { SocialPreview } from '../inspector/InspectorSocial'
import { AccessNotice } from '../../components/AccessNotice'
import { checks } from './Check'

// Only use an exact URL from this live read. Stored asset records may describe other renditions.
// Calling the shared bounded reader in the native page allows cancellation on slide change.
export function previewSource(url: string | undefined, access: SiteAccess) {
  if (!nativeApp || !url || !access.managed || !covers(access,url)) return
  const address = pageAddress(url)
  if (!address) return
  const original = new URL(url)
  if (!original.username && !original.password) return url
}

type File = { format: string; bytes: number; base64?: string }
/** #86 F2: a capture's image read by Data Bridge, the gallery's path (webImageTransfer). Chrome decides by CORS and access. */
export type BridgeRead = (signal: AbortSignal) => Promise<File>
export type PreviewState = { file?: File | null; access?: string }

/** `file` null: the read failed; `access`: the origin AXO lacks access to, when that was the reason. */
export function usePreview(source?: string, bridge?: BridgeRead): PreviewState {
  const [state, setState] = useState<PreviewState & { key: string | BridgeRead }>()
  const key = source ?? bridge
  useEffect(() => {
    if (!key) return
    const controller = new AbortController()
    const read = source ? readImage(source,'file',controller.signal,'error') : bridge!(controller.signal)
    void read.then(file => {
      if (!controller.signal.aborted) setState({ key, file })
    }, (error: { access?: unknown }) => {
      if (!controller.signal.aborted) setState({ key, file:null, ...(typeof error?.access === 'string' && { access:error.access }) })
    })
    return () => controller.abort()
  }, [key, source, bridge])
  return state && state.key === key ? state : {}
}

/** Why no preview: a concrete reason instead of one message for every case (#86 F2). */
export function previewReason({ file, access }: PreviewState, requested: boolean, unavailable = 'Náhled se načítá jen z aktuální analýzy otevřené karty.') {
  if (!requested) return unavailable
  if (access) return 'Chybí přístup k ' + new URL(access).host + '.'
  if (file === null) return 'Web obrázek nevydal (CORS, chyba nebo nepodporovaný formát).'
  return ''
}

export function Picture({ state, requested, alt = '', onSize, unavailable }: {
  state: PreviewState; requested: boolean; alt?: string; onSize?: (width: number,height: number) => void; unavailable?: string
}) {
  const [failed, fail] = useState(false)
  const { file } = state
  const src = file?.base64 && /^image\/[a-z0-9.+-]+$/i.test(file.format) ? 'data:' + file.format + ';base64,' + file.base64 : undefined
  const reason = failed ? 'Soubor nelze zobrazit.' : previewReason(state, requested, unavailable) || (file && !src ? 'Soubor nelze zobrazit.' : '')
  return <div className="grid min-h-36 place-items-center rounded-lg border border-border bg-muted p-2 text-center text-muted-foreground">
    {reason ? <span>Náhled nedostupný · {reason}</span>
      : src ? <img className="h-40 w-full object-contain" src={src} alt={alt} onError={() => fail(true)}
          onLoad={e => onSize?.(e.currentTarget.naturalWidth,e.currentTarget.naturalHeight)} />
        : 'Načítání náhledu…'}
  </div>
}

function Cover({ source, onSize, unavailable }: { source?: string; onSize: (w: number,h: number) => void; unavailable: string }) {
  const state = usePreview(source)
  return <Picture state={state} requested={!!source} onSize={onSize} unavailable={unavailable} />
}

type SocialData = Pick<Collection,'openGraph' | 'url'>
export function useSocial(data: SocialData | undefined, page: PageCaptureProps, live: boolean) {
  const [size, setSize] = useState<{ data: SocialData; width: number; height: number; access: SiteAccess }>()
  const tags = data?.openGraph ?? []
  const index = tags.findIndex(p => p.name.toLowerCase() === 'og:image')
  const image = tags[index]
  const exact = !!image && 'exact' in image && image.exact === true
  const source = live && exact ? previewSource(image.content, page.access) : undefined
  // #86 F2: name the reason; an origin without access can be granted here like in the gallery.
  const origin = live && exact && !source && pageAddress(image.content) ? new URL(image.content).origin : undefined
  const blocked = origin && page.access.managed && !covers(page.access, image!.content) ? origin : undefined
  const unavailable = !live ? 'Náhled se načítá jen z aktuální analýzy otevřené karty.'
    : !exact ? 'Adresa og:image neodpovídá přesně uložené hodnotě, AXO ji nenačítá.'
    : blocked ? 'Chybí přístup k ' + new URL(blocked).host + '.' : 'Náhled nelze načíst.'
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
    section:'Social', category:'Social', title:'Načtení obrázku v AXO', subject:'og:image:load',
    status:conflict ? 'Varování' : current ? 'V pořádku' : 'Neověřeno',
    ...(!current && (blocked ? { basis:'noAccess' as const } : !live ? { basis:'sourceLacks' as const } : {})),
    evidence:measured + declared, reason:conflict ? 'Rozměry neodpovídají značkám OG.' : current ? 'Obrázek se v AXO načetl.' : unavailable,
    advice:conflict ? 'Sjednoťte rozměry s použitým obrázkem.' : 'Načtení v AXO nedokládá přístup sociálních sítí. Ověřte obrázek z veřejné adresy.',
  }] : []
  const content = (all: Finding[]) => data && <>
    <SocialPreview data={data} page={page} preview={<Cover key={source} source={source} unavailable={unavailable}
      onSize={(width,height) => setSize({ data,width,height,access:page.access })} />} />
    {blocked && <AccessNotice access={page.access} origins={[blocked]}>Pro náhled og:image povolte přístup k</AccessNotice>}
    <dl className="divide-y divide-border">
      {['og:title','og:description','og:url','og:image'].map(key => {
        const value = tags.find(p => p.name.toLowerCase() === key)?.content ?? ''
        return <div key={key} className="space-y-1 py-2">
          <dt className="font-medium">{key}</dt>
          <dd>{(key === 'og:url' || key === 'og:image' ? pageAddress(value)?.href || value : value) || 'Nedoloženo'}
            {key === 'og:image' && declared}{key === 'og:image' && image && ' · načteno v AXO ' + measured}</dd>
          <dd>{checks(all, key)}{key === 'og:image' && checks(all, 'og:image:load')}</dd>
        </div>
      })}
    </dl>
  </>
  return { findings,content }
}

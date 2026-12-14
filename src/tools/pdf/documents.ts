import { webOrigin, originPattern } from '../../../extension/protocol.js'
import { covers, type SiteAccess } from '../../core/bridge/siteAccess'
import { o2 } from '../../core/domains/o2'

// O2 also serves files at extensionless CMS addresses. The format belongs to the
// individual file row, never to the entire table or every link labelled "Stáhnout".
function isPdfAsset(element: Element, url: URL, pageUrl: string) {
  if (!element.matches('td.d3-file-tables__download > a[href]') ||
      !o2.isPublicUrl(url) || !o2.assetIdentity(url) || url.origin !== new URL(pageUrl).origin) return false
  const row = element.closest('tr')
  return row && Array.from(row.querySelectorAll('svg use')).some(icon =>
    icon.closest('tr') === row && (icon.getAttribute('href') ?? icon.getAttribute('xlink:href')) === '#o3-file-pdf')
}

// Only the native capture holds these request addresses. Never persist them in PageMetadata.
export function pdfTargets(doc: Document, pageUrl = doc.URL) {
  const targets = new Set<string>()
  for (const element of doc.querySelectorAll('a[href], area[href], embed[src], iframe[src]:not([srcdoc]), object[data], link[type][href]')) {
    const attribute = element.matches('object') ? 'data' : element.matches('embed, iframe') ? 'src' : 'href'
    const raw = element.getAttribute(attribute)
    if (!raw?.trim() || raw.trimStart().startsWith('#')) continue
    try {
      const url = new URL(raw, doc.baseURI)
      if (!webOrigin(url.href)) continue
      const type = element.getAttribute('type')?.split(';')[0].trim().toLowerCase()
      if (!/\.pdf$/i.test(url.pathname) && type !== 'application/pdf' &&
          !/\.pdf$/i.test(element.getAttribute('download') ?? '') && !isPdfAsset(element, url, pageUrl)) continue
      url.hash = ''
      targets.add(url.href)
    } catch { /* Invalid document address. */ }
  }
  return [...targets]
}

export function pdfName(address: string) {
  let name = new URL(address).pathname.split('/').pop() ?? ''
  try { name = decodeURIComponent(name) } catch { /* Keep malformed escapes literal. */ }
  const stem = name.replace(/\.pdf$/i, '').replace(/[^\p{L}\p{N} _()-]/gu, '_').slice(0, 64).trim()
  return (stem && !/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(stem) ? stem : 'dokument') + '.pdf'
}

export function allowed(access: SiteAccess, source: string, address: string) {
  if (!access.managed || !webOrigin(address) || !covers(access, source)) return false
  const url = new URL(address)
  // A page must not turn a wildcard grant into arbitrary cross-site requests.
  return url.origin === new URL(source).origin ||
    (!url.port && url.protocol === 'https:' && access.grants.some(g => g.pattern === originPattern(address)))
}

export const fileLimit = 32 * 1024 * 1024
export const archiveLimit = 96 * 1024 * 1024

export async function readPdf(address: string, remaining: number, signal: AbortSignal) {
  if (!remaining) return 'ZIP je plný, stáhněte zvlášť'
  const limit = Math.min(fileLimit, remaining)
  const controller = new AbortController()
  const cancel = () => controller.abort()
  signal.throwIfAborted()
  signal.addEventListener('abort', cancel, { once: true })
  const timer = setTimeout(cancel, 30000)
  try {
    const response = await fetch(address, { credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
      cache: 'no-store', signal: controller.signal })
    if (response.status !== 200 || !response.body) return 'Nedostupné (HTTP ' + response.status + ')'
    const tooLarge = limit < fileLimit ? 'Překročen limit ZIPu, stáhněte zvlášť' : 'Soubor přesahuje 32 MiB'
    if (Number(response.headers.get('Content-Length')) > limit) return tooLarge
    const reader = response.body.getReader()
    const chunks: Uint8Array<ArrayBuffer>[] = []
    let size = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > limit) return tooLarge
      chunks.push(value)
    }
    const blob = new Blob(chunks, { type: 'application/pdf' })
    if (await blob.slice(0, 5).text() !== '%PDF-' || !(await blob.slice(-1024).text()).includes('%%EOF')) {
      return 'Neplatný nebo neúplný PDF soubor'
    }
    return blob
  } catch {
    return controller.signal.aborted ? 'Vypršel časový limit' : 'Stažení selhalo nebo došlo k přesměrování'
  } finally {
    controller.abort()
    clearTimeout(timer)
    signal.removeEventListener('abort', cancel)
  }
}

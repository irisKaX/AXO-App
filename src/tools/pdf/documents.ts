import { protectedElement, publicText } from '../../core/collector/privacy'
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

/** One PDF of a page: the request address and, when the page states them, its name and size as written there. */
export type PdfTarget = { url: string; title?: string; size?: string }

const sizePattern = /(\d{1,3}(?:[ \u00a0]\d{3})+|\d+)(?:[.,](\d+))?\s*(B|[kK]i?B|[MG]i?B)/
const wholeSize = new RegExp('^' + sizePattern.source + '$')
// A label made only of these words names the action ("Stáhnout soubor"), not the document.
const generic = /^(stáhnout|stahnout|stažení|ke|download|pdf|soubor|souboru|dokument|file|zde|here|click|klikněte|více|open|otevřít|zobrazit|view|zdarma|formát|format)$/i
const clean = (text?: string | null) => (text ?? '').replace(/\s+/g, ' ').trim()
// #101 review: an address is never a name; its query or fragment may carry an access token.
// Also relative paths ("/report.pdf"), opaque tokens glued to a word ("report.pdf?TEST123", "a.pdf#TEST") and a
// query-only address ("?TEST123"), which the page may print as the link text.
const addressLike = /[a-z][\w+.-]*:\/\/|\bwww\.|[?&#][^\s=]*=|\S[?#]\S|(^|\s)\?\S|^#\S|(^|\s)\.{0,2}\/\S|^[\w-]+(\.[\w-]+)*\.[a-z]{2,}\/\S/i

/** Splits a stated size such as "(PDF, 245 kB)" off a label; never invents either part. */
function parseLabel(raw?: string | null) {
  let text = clean(raw)
  let size: string | undefined
  const note = text.match(/[([]\s*(?:pdf\s*[,;:]?\s*)?([^()[\]]*?)\s*[)\]]\s*$/i)
  const stated = note?.[1].match(wholeSize)
  if (note && (stated || /^pdf$/i.test(clean(note[0].replace(/[()[\]]/g, ''))))) {
    if (stated) size = clean(note[1])
    text = clean(text.slice(0, note.index))
  }
  // A leading action ("Stáhnout soubor …") is dropped; a label of nothing else names no document.
  text = text.replace(/^(stáhnout|stahnout|download|otevřít|open|zobrazit|view)(\s+(soubor|dokument|file|pdf))?\s*[:–-]?\s+/i, '')
  // Only words name a document: not an address, a bare number ("1."), a size or the action alone.
  if (!text || addressLike.test(text) || !/\p{L}/u.test(text) || text.split(' ').every(word => generic.test(word)) ||
      wholeSize.test(text)) text = ''
  return { title: text.slice(0, 200) || undefined, size }
}

/**
 * The document's name and size exactly as the page shows them next to its link. Its own label comes first; the
 * cells of its table row count only when the row holds no other PDF, and only when they are unambiguous.
 */
function describe(element: Element, ownRow: boolean, plainRow: boolean): Omit<PdfTarget, 'url'> {
  const row = ownRow ? element.closest('tr') : null
  const own = [element.getAttribute('aria-label'), element.matches('a, area') ? publicText(element) : null,
    element.getAttribute('title'), element.matches('area') ? element.getAttribute('alt') : null,
    ...Array.from(element.querySelectorAll('img[alt]'), image => protectedElement(image) ? null : image.getAttribute('alt'))].map(parseLabel)
  // O2 file tables (#42): title and size have their own cells; the link only says "Stáhnout".
  const o2Title = row?.querySelector(':scope > td.d3-file-tables__title')
  const sizeCell = row?.querySelector(':scope > td.d3-file-tables__size')
  const o2Size = clean(sizeCell && publicText(sizeCell))
  const cells = row && plainRow ? Array.from(row.cells).filter(cell => !cell.contains(element)).map(cell => clean(publicText(cell))) : []
  const sizes = cells.filter(text => wholeSize.test(text))
  const title = (o2Title && parseLabel(publicText(o2Title)).title) || own.find(label => label.title)?.title ||
    cells.map(text => parseLabel(text).title).find(Boolean)
  const size = (wholeSize.test(o2Size) ? o2Size : undefined) ?? own.find(label => label.size)?.size ??
    (sizes.length === 1 ? sizes[0] : undefined)
  return { ...title && { title }, ...size && { size: size.slice(0, 24) } }
}

// Only the native capture holds these request addresses. Never persist them in PageMetadata.
export function pdfTargets(doc: Document, pageUrl = doc.URL): PdfTarget[] {
  const found: { element: Element; url: string }[] = []
  for (const element of doc.querySelectorAll('a[href], area[href], embed[src], iframe[src]:not([srcdoc]), object[data], link[type][href]')) {
    if (protectedElement(element)) continue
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
      found.push({ element, url: url.href })
    } catch { /* Invalid document address. */ }
  }
  // A row describes its document only when every PDF link in it leads to the same file.
  const rows = new Map<Element, Set<string>>()
  for (const { element, url } of found) {
    const row = element.closest('tr')
    if (row) rows.set(row, (rows.get(row) ?? new Set()).add(url))
  }
  // #108 re-review: free cell text counts only in a row with no nested rows and no link to any other file
  // (a DOCX beside it, a PDF in an inner table); otherwise the name falls back to the address and the size to "—".
  const plain = new Map<Element, boolean>()
  const plainRow = (row: HTMLTableRowElement, url: string) => {
    if (!plain.has(row)) plain.set(row, !row.querySelector('tr') && Array.from(row.querySelectorAll('a[href], area[href]'))
      .every(link => { try { const other = new URL(link.getAttribute('href')!, doc.baseURI); other.hash = ''; return other.href === url } catch { return false } }))
    return plain.get(row)!
  }
  const targets = new Map<string, PdfTarget>()
  for (const { element, url } of found) {
    const row = element.closest('tr')
    const target = { url, ...describe(element, !row || rows.get(row)!.size === 1, !!row && plainRow(row, url)) }
    const known = targets.get(url)
    // A repeated link keeps one occurrence whole: the first with a name, otherwise the first with a size.
    if (!known || (!known.title && (target.title || (!known.size && target.size)))) targets.set(url, target)
  }
  return [...targets.values()]
}

/** Bytes of a size stated on the page (kB = 1000 B, KiB = 1024 B), or undefined when there is none. */
export function sizeBytes(size?: string) {
  const match = size?.match(wholeSize)
  if (!match) return undefined
  const value = Number(match[1].replace(/[ \u00a0]/g, '') + (match[2] ? '.' + match[2] : ''))
  const unit = match[3].toUpperCase()
  const base = unit.includes('I') ? 1024 : 1000
  return value * base ** ('BKMG'.indexOf(unit[0]))
}

/** Older bridges delivered bare addresses. */
export function normalizeTargets(pdfs: (PdfTarget | string)[] | undefined): PdfTarget[] {
  const unique = new Map<string, PdfTarget>()
  for (const entry of pdfs ?? []) {
    const target = typeof entry === 'string' ? { url: entry } : entry
    if (!unique.has(target.url)) unique.set(target.url, target)
  }
  return [...unique.values()]
}

/** The file name in the address, when it ends in .pdf (shown only when the page gives no name). */
export function addressName(address: string) {
  let name = new URL(address).pathname.split('/').pop() ?? ''
  try { name = decodeURIComponent(name) } catch { /* Keep malformed escapes literal. */ }
  return /\.pdf$/i.test(name) ? clean(name.replace(/\.pdf$/i, '')) || undefined : undefined
}

export function pdfName(address: string, title?: string) {
  let name = title ?? new URL(address).pathname.split('/').pop() ?? ''
  if (!title) try { name = decodeURIComponent(name) } catch { /* Keep malformed escapes literal. */ }
  const stem = name.replace(/\.pdf$/i, '').replace(/[^\p{L}\p{N} _()-]/gu, '_').slice(0, title ? 120 : 64).trim()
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

/** `progress` receives the bytes read and, when the server states it, the expected length. */
export async function readPdf(address: string, remaining: number, signal: AbortSignal,
  progress?: (received: number, length?: number) => void) {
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
    const length = Number(response.headers.get('Content-Length')) || undefined
    if (length && length > limit) return tooLarge
    const reader = response.body.getReader()
    const chunks: Uint8Array<ArrayBuffer>[] = []
    let size = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > limit) return tooLarge
      chunks.push(value)
      progress?.(size, length)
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

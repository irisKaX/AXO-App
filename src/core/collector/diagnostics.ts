import { publicText, privateText, protectedElement, publicAttribute } from './privacy'
import { storableCanonical } from '../data/identity'
import { measured, type Area, type Areas } from './coverage'

// Counts retain evidence that normalization intentionally removes, without retaining raw targets or invalid JSON.
export function documentDiagnostics(document: Document) {
  const lang = (publicAttribute(document.documentElement, 'lang') ?? '').trim()
  const viewport = (publicAttribute(document.head?.querySelector('meta[name="viewport" i]'), 'content') ?? '').trim()
  const incomplete: Area[] = []
  const coverage: Areas = {
    lang: measured(1, Infinity, lang.length > 80 ? 'length' : undefined),
    viewport: measured(1, Infinity, viewport.length > 512 ? 'length' : undefined),
  }
  return {
    coverage, incomplete, canonicalInvalid: false,
    lang: lang.slice(0, 80),
    viewport: viewport.slice(0, 512),
    invalidJson: 0, emptyLinks: 0, invalidLinks: 0,
  }
}

// Keep the global Collector limit while attributing each synchronous read's cuts to its own evidence.
export function trackAreas(d: ReturnType<typeof documentDiagnostics>, cuts: () => number) {
  return <T>(area: Area, read: () => T, count = 1, limit = Infinity) => {
    const before = cuts()
    const value = read()
    d.coverage[area] = measured(count, limit, cuts() !== before ? 'length' : undefined)
    return value
  }
}

export function canonicalOf(document: Document, base: string, d: ReturnType<typeof documentDiagnostics>) {
  d.coverage.canonical = measured(1)
  const declaration = document.head?.querySelector('link[rel~="canonical" i]')
  if (!declaration || protectedElement(declaration)) return ''
  const href = declaration.getAttribute('href')?.trim()
  const address = new URL(base)
  address.search = ''
  address.hash = ''
  let safe: string | undefined
  try { if (href) safe = storableCanonical(new URL(href, address).href) } catch { /* malformed declaration */ }
  if (!safe) d.canonicalInvalid = true
  if (safe && safe.length > 2048) { d.coverage.canonical = measured(1, Infinity, 'length'); return '' }
  return safe ?? ''
}

// Drop a truncated directive's trailing token: a clipped "noindexable" must not become "noindex".
export function robotsContent(value: string | null, text: (value: string | null, limit?: number) => string) {
  const prefix = text(value, 2048)
  if (prefix.length < 2048) return prefix
  const next = text(value, 2049)[2048]
  if (!next || /[,\s]/.test(next)) return prefix
  return prefix.replace(/[^,\s]+$/, '')
}

export function headingName(element: Element, rendered = false) {
  const text = publicText(element, rendered)
  if (text.trim()) return text
  return Array.from(element.querySelectorAll('img[alt]'))
    .filter(img => !privateText(img) && !img.closest('[hidden], [aria-hidden="true"]'))
    .filter(img => !element.ownerDocument.defaultView || img.checkVisibility({ checkVisibilityCSS: true }))
    .map(img => img.getAttribute('alt')).join(' ').trim()
}

export function headingText(element: Element, rendered = false) {
  const text = headingName(element, rendered)
  return !text && privateText(element) ? { text, textUnavailable: true } : { text }
}

export function countLink(diagnostics: ReturnType<typeof documentDiagnostics>, href: string, base: string) {
  if (!href.trim()) diagnostics.emptyLinks++
  else {
    try { new URL(href, base) } catch { diagnostics.invalidLinks++ }
  }
}

export function hasImageSource(image: Element) {
  return Boolean(image.getAttribute('src')?.trim() || image.getAttribute('srcset')?.trim() ||
    (image.parentElement?.tagName === 'PICTURE' && Array.from(image.parentElement.querySelectorAll('source[srcset]'))
      .some(source => source.getAttribute('srcset')?.trim())))
}

export function altDiagnostics(images: { alt: string | null }[]) {
  return {
    missingAlt: images.filter(i => i.alt === null).length,
    emptyAlt: images.filter(i => i.alt !== null && !i.alt.trim()).length,
  }
}

export type Diagnostics = Omit<ReturnType<typeof documentDiagnostics>, 'incomplete' | 'canonicalInvalid' | 'coverage'> & {
  coverage?: Areas
  incomplete?: Area[]
  canonicalInvalid?: boolean
  offerCardsComplete?: boolean
  offers?: { components: number; microdata: number; protected: number; omitted: number }
  layout?: { width: number; content: number }
  images?: ReturnType<typeof altDiagnostics> & { missingSource: number; failed?: number; noSource?: number; noSize?: number }
}

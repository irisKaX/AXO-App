import { finish, notRun, unsupported, type Area } from './coverage'
import { linkDiagnostics, splitLinks } from './linkDiagnostics'
import { linkContext } from './linkContext'
import { altDiagnostics, canonicalOf, countLink, documentDiagnostics, hasImageSource, headingText, robotsContent, trackAreas } from './diagnostics'
import type { Section, StoredPage } from '../data/database'
import { protection, storableCanonical } from '../data/identity'
import { protectedElement, protectedSelector, publicText, publicTitle, publicAttribute, publicUrls } from './privacy'
import { readStructured } from './structured'

/**
 * Extraction from served HTML (Data Bridge `AXO_SITE_FETCH`). The HTML is parsed, never run: scripts and
 * styles do not execute, so this is the state of the HTML as served, not the rendered page.
 */

/** A served page as an inert document; nothing in it loads or runs. */
export function servedDocument(html: string) {
  return new DOMParser().parseFromString(html, 'text/html')
}

const skipped = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'IFRAME', 'OBJECT', 'CANVAS', 'HEAD'])
const inline = new Set(['A', 'ABBR', 'B', 'BDI', 'BDO', 'CITE', 'CODE', 'DATA', 'DFN', 'EM', 'I', 'KBD', 'MARK', 'Q', 'S',
  'SAMP', 'SMALL', 'SPAN', 'STRONG', 'SUB', 'SUP', 'TIME', 'U', 'VAR', 'WBR', 'FONT', 'LABEL'])

export function collapse(value: string) {
  return value.replace(/[\s  ​]+/g, ' ').trim().normalize('NFC')
}

function hiddenInHtml(element: Element) {
  if (element.hasAttribute('hidden') || element.getAttribute('aria-hidden') === 'true' && element.tagName === 'svg') return true
  const style = element.getAttribute('style')?.replace(/\s/g, '').toLowerCase() ?? ''
  return style.includes('display:none') || style.includes('visibility:hidden')
}

/** Splits the served HTML into searchable fields. Styles and scripts do not run, so this is the HTML state. */
export function parsePage(html: string | Document, url: string, graph?: ReturnType<typeof readStructured>): Pick<StoredPage, 'protection' | 'title' | 'sections' | 'layout' | 'meta' | 'headings' | 'alts' | 'structured'> {
  const document = typeof html === 'string' ? servedDocument(html) : html
  const meta: { name: string; value: string }[] = []
  const title = collapse(publicUrls(publicTitle(document)))
  if (title) meta.push({ name: 'title', value: title })
  for (const element of Array.from(document.querySelectorAll('meta[content]'))) {
    if (protectedElement(element)) continue
    const name = (element.getAttribute('name') || element.getAttribute('property') || '').toLowerCase()
    if (/^(description|keywords|robots|og:title|og:description|twitter:title|twitter:description)$/.test(name)) {
      meta.push({ name, value: collapse(publicUrls(element.getAttribute('content') ?? '')) })
    }
  }
  const canonical = publicAttribute(document.head?.querySelector('link[rel~="canonical" i]'), 'href')
  if (canonical) {
    try {
      const value = storableCanonical(new URL(canonical, url).href)
      if (value) meta.push({ name: 'canonical', value })
    } catch { /* invalid canonical */ }
  }

  // JSON-LD is stored as readable text: string values without markup, labelled by the block's type.
  const decoder = document.createElement('div')
  const readable = (value: string) => {
    if (!/[<&]/.test(value)) return collapse(value)
    decoder.innerHTML = value.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')
    return collapse(decoder.textContent ?? '')
  }
  const structured = (graph ?? readStructured(document)).values.map(data => {
    const values: string[] = []
    const walk = (value: unknown, key = ''): void => {
      if (typeof value === 'string') {
        if (!key.startsWith('@') && !/^https?:\/\//.test(value)) values.push(readable(value))
      } else if (typeof value === 'number') values.push(String(value))
      else if (Array.isArray(value)) value.forEach((item) => walk(item, key))
      else if (value && typeof value === 'object') for (const [child, item] of Object.entries(value)) walk(item, child)
    }
    try {
      walk(data)
      const type = [data].flat().map((item) => (item as Record<string, unknown> | null)?.['@type']).flat().filter((item) => typeof item === 'string').join(', ')
      return `${type || 'JSON-LD'}\u0000${values.filter(Boolean).join(' · ')}`
    } catch {
      return ''
    }
  }).filter(Boolean)

  const sections: Section[] = [{ heading: '', text: '' }]
  const layout: string[] = []
  const headings: { level: number; text: string }[] = []
  const alts: string[] = []
  const parts: string[] = []
  let layoutDepth = 0

  const flush = () => {
    const text = collapse(publicUrls(parts.join('')))
    parts.length = 0
    if (!text) return
    const current = sections[sections.length - 1]
    current.text = current.text ? `${current.text} ${text}` : text
  }

  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      if (layoutDepth) layout.push(node.textContent ?? '')
      else parts.push(node.textContent ?? '')
      return
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return
    const element = node as Element
    const tag = element.tagName.toUpperCase()
    if (skipped.has(tag) || hiddenInHtml(element)) return
    if (element.matches(protectedSelector)) { (layoutDepth ? layout : parts).push(' '); return }
    if (tag === 'IMG' || (tag === 'INPUT' && element.getAttribute('type') === 'image')) {
      const alt = collapse(publicUrls(element.getAttribute('alt') ?? ''))
      if (alt) alts.push(alt)
      return
    }
    const isLayout = tag === 'HEADER' || tag === 'FOOTER' || tag === 'NAV' || element.getAttribute('role') === 'navigation'
    const heading = /^H[1-6]$/.test(tag)
    if (heading) {
      const text = collapse(publicUrls(publicText(element)))
      if (text) headings.push({ level: Number(tag[1]), text })
      if (!layoutDepth && text) {
        // The heading is its own field; the section body follows it.
        flush()
        sections.push({ heading: text, level: Number(tag[1]), text: '' })
        return
      }
    }
    if (isLayout) layoutDepth++
    const block = !inline.has(tag)
    if (block) (layoutDepth ? layout : parts).push(' ')
    for (const child of Array.from(element.childNodes)) walk(child)
    if (block) (layoutDepth ? layout : parts).push(' ')
    if (isLayout) layoutDepth--
  }
  if (document.body && !protectedElement(document.body)) walk(document.body)
  flush()

  return {
    protection, title, meta, structured, headings, alts: Array.from(new Set(alts)),
    sections: sections.filter(({ heading, text }) => heading || text),
    layout: collapse(publicUrls(layout.join(''))),
  }
}

// --- Normalized fields (the same rules and limits as extension/collect.js for the rendered page) -----------

const maxItems = 250
const robotsName = /^(robots|[\w-]*bot[\w-]*|slurp|baiduspider|yandex)$/i

/** Metadata, headings, links, Open Graph and JSON-LD of a served document; `truncated` when a limit cut a list. */
export function servedFields(document: Document, baseUrl: string, graph = readStructured(document)) {
  let cuts = 0
  const text = (value: string | null | undefined, limit = 2048) => {
    const cleaned = collapse(publicUrls(value ?? ''))
    if (cleaned.length > limit) cuts++
    return cleaned.slice(0, limit)
  }
  let linkBase = baseUrl
  try {
    const declared = new URL(publicAttribute(document.querySelector('base[href]'), 'href') ?? '', baseUrl)
    if (!['data:', 'javascript:'].includes(declared.protocol)) linkBase = declared.href
  } catch { /* Invalid base falls back to the response address. */ }
  const httpUrl = (value: string | null | undefined, base = baseUrl) => {
    if (!value?.trim()) return ''
    try {
      const url = new URL(value, base)
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return ''
      url.username = ''
      url.password = ''
      url.search = ''
      url.hash = ''
      if (url.href.length > 2048) { cuts++; return '' }
      return url.href
    } catch {
      return ''
    }
  }
  const all = <T>(area: Area, selector: string, read: (element: Element) => T, limit = maxItems) => {
    const elements = Array.from(document.querySelectorAll(selector)).filter(el =>
      /^H[1-6]$/.test(el.tagName) || !protectedElement(el))
    return measure(area, () => elements.slice(0, limit).map(read), elements.length, limit)
  }
  const meta = (name: string) => text(publicAttribute(document.head?.querySelector(`meta[name="${name}" i]`), 'content'))

  const diagnostics = documentDiagnostics(document)
  const measure = trackAreas(diagnostics, () => cuts)
  diagnostics.invalidJson = graph.invalidJson
  const structured = graph.values.map(value => JSON.stringify(value))
  Object.assign(diagnostics.coverage, { structured:graph.coverage, components:notRun, elements:unsupported,
    backgrounds:unsupported, offers:unsupported, controls:unsupported, markup:unsupported, metaEvidence:unsupported })

  const { linkDetails, otherLinks } = splitLinks(all('links', 'a[href], area[href]', (element) => {
    const href = element.getAttribute('href') ?? ''
    countLink(diagnostics, href, linkBase)
    const url = httpUrl(href, linkBase)
    return {
      url, ...linkContext(element, linkBase, url),
      ...linkDiagnostics(element, baseUrl, url, linkBase),
      anchor: text(publicText(element), 256),
      rel: text(element.getAttribute('rel'), 128), target: text(element.getAttribute('target'), 64),
    }
  }, Infinity))

  const images = all('images', 'img', image => ({ alt: image.getAttribute('alt'), hasSource: hasImageSource(image) }))
  const title = measure('title', () => text(publicTitle(document)))
  const canonical = canonicalOf(document, baseUrl, diagnostics)
  return {
    diagnostics: { ...diagnostics, images: { ...altDiagnostics(images), missingSource: images.filter(i => !i.hasSource).length } },
    title,
    metaTitle: measure('metaTitle', () => meta('title') || title),
    description: measure('description', () => meta('description')),
    canonical,
    robots: all('robots', 'head meta[name][content]', (element) => ({
      name: text(element.getAttribute('name')), content: robotsContent(element.getAttribute('content'), text),
    })).filter(({ name }) => robotsName.test(name)),
    headings: all('headings', 'h1,h2,h3,h4,h5,h6', element => {
      const heading = headingText(element)
      return { level: Number(element.tagName[1]), ...heading, text: text(heading.text) }
    }),
    links: linkDetails.map(link => link.url), linkDetails, otherLinks,
    openGraph: all('social', 'head meta[property^="og:" i], head meta[name^="og:" i]', (element) => {
      const name = text(element.getAttribute('property') || element.getAttribute('name'))
      const value = (element.getAttribute('content') ?? '').trim()
      return { name, content: /^https?:\/\//i.test(value) ? httpUrl(value) : text(value) }
    }),
    structured,
    truncated: finish(diagnostics),
  }
}

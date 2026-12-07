/** Local full-text search over pages fetched by Data Bridge and stored in IndexedDB. */

export const allowedHost = 'www.o2.cz'

export type PageStatus = 'ok' | 'error' | 'blocked' | 'pending'
export type Section = { heading: string; level?: number; text: string }

export type StoredPage = {
  url: string
  status: PageStatus
  origin: 'sitemap' | 'custom'
  finalUrl?: string
  httpStatus?: number
  error?: string
  fetchedAt?: number
  title?: string
  /** Content parsed from the served HTML, not from the rendered page. */
  source?: 'html'
  sections?: Section[]
  layout?: string
  meta?: { name: string; value: string }[]
  headings?: { level: number; text: string }[]
  alts?: string[]
  structured?: string[]
}

export type Scope = 'text' | 'layout' | 'meta' | 'headings' | 'alts' | 'structured'
export const scopeLabels: Record<Scope, string> = {
  text: 'Viditelný text', layout: 'Hlavička, menu a patička', meta: 'Metadata', headings: 'Nadpisy',
  alts: 'ALT texty', structured: 'Strukturovaná data',
}

// --- Parsing ----------------------------------------------------------------------------------------------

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
export function parsePage(html: string, url: string): Pick<StoredPage, 'title' | 'sections' | 'layout' | 'meta' | 'headings' | 'alts' | 'structured'> {
  const document = new DOMParser().parseFromString(html, 'text/html')
  const meta: { name: string; value: string }[] = []
  const title = collapse(document.title)
  if (title) meta.push({ name: 'title', value: title })
  for (const element of Array.from(document.querySelectorAll('meta[content]'))) {
    const name = (element.getAttribute('name') || element.getAttribute('property') || '').toLowerCase()
    if (/^(description|keywords|robots|og:title|og:description|twitter:title|twitter:description)$/.test(name)) {
      meta.push({ name, value: collapse(element.getAttribute('content') ?? '') })
    }
  }
  const canonical = document.querySelector('link[rel~="canonical" i]')?.getAttribute('href')
  if (canonical) {
    try { meta.push({ name: 'canonical', value: new URL(canonical, url).href }) } catch { /* invalid canonical */ }
  }

  // JSON-LD is stored as readable text: string values without markup, labelled by the block's type.
  const decoder = document.createElement('div')
  const readable = (value: string) => {
    if (!/[<&]/.test(value)) return collapse(value)
    decoder.innerHTML = value.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')
    return collapse(decoder.textContent ?? '')
  }
  const structured = Array.from(document.querySelectorAll('script[type="application/ld+json" i]'), (script) => {
    const values: string[] = []
    const walk = (value: unknown, key = ''): void => {
      if (typeof value === 'string') {
        if (!key.startsWith('@') && !/^https?:\/\//.test(value)) values.push(readable(value))
      } else if (typeof value === 'number') values.push(String(value))
      else if (Array.isArray(value)) value.forEach((item) => walk(item, key))
      else if (value && typeof value === 'object') for (const [child, item] of Object.entries(value)) walk(item, child)
    }
    try {
      const data: unknown = JSON.parse(script.textContent ?? '')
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
    const text = collapse(parts.join(''))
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
    if (tag === 'IMG' || (tag === 'INPUT' && element.getAttribute('type') === 'image')) {
      const alt = collapse(element.getAttribute('alt') ?? '')
      if (alt) alts.push(alt)
      return
    }
    const isLayout = tag === 'HEADER' || tag === 'FOOTER' || tag === 'NAV' || element.getAttribute('role') === 'navigation'
    const heading = /^H[1-6]$/.test(tag)
    if (heading) {
      const text = collapse(element.textContent ?? '')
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
  if (document.body) walk(document.body)
  flush()

  return {
    title, meta, structured, headings, alts: Array.from(new Set(alts)),
    sections: sections.filter(({ heading, text }) => heading || text),
    layout: collapse(layout.join('')),
  }
}

// --- Sitemaps and URLs ------------------------------------------------------------------------------------

/** Public pages of www.o2.cz only; private, order and account areas are never collected. */
export function eligibleUrl(value: string): string | undefined {
  try {
    const url = new URL(value.trim())
    if (url.protocol !== 'https:' || url.hostname !== allowedHost || url.username || url.password) return undefined
    if (/^\/(o2service|osobni\/ccc|telefony-a-zarizeni\/(basket|api)|kosik|objednavka|prihlaseni|login|moje-o2)(\/|$)/i.test(url.pathname)) return undefined
    url.hash = ''
    return url.href
  } catch {
    return undefined
  }
}

export function parseSitemap(xml: string) {
  const document = new DOMParser().parseFromString(xml, 'application/xml')
  if (document.querySelector('parsererror')) throw new Error('Sitemap není platné XML.')
  const locs = (selector: string) => Array.from(document.getElementsByTagNameNS('*', selector))
    .map((element) => element.getElementsByTagNameNS('*', 'loc')[0]?.textContent?.trim() ?? '').filter(Boolean)
  return { sitemaps: locs('sitemap'), urls: locs('url') }
}

// --- IndexedDB --------------------------------------------------------------------------------------------

const database = 'axo-site-search'
let opening: Promise<IDBDatabase> | undefined

function open() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(database, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('pages', { keyPath: 'url' })
      request.result.createObjectStore('state')
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  return opening
}

function done(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error)
  })
}

export async function loadPages(): Promise<StoredPage[]> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const request = db.transaction('pages').objectStore('pages').getAll()
    request.onsuccess = () => resolve(request.result as StoredPage[])
    request.onerror = () => reject(request.error)
  })
}

export async function savePages(pages: StoredPage[]) {
  const db = await open()
  const transaction = db.transaction('pages', 'readwrite')
  for (const page of pages) transaction.objectStore('pages').put(page)
  await done(transaction)
}

export async function clearPages() {
  const db = await open()
  const transaction = db.transaction(['pages', 'state'], 'readwrite')
  transaction.objectStore('pages').clear()
  transaction.objectStore('state').clear()
  await done(transaction)
}

export type SearchState = { sitemapsReadAt?: number; sitemaps?: string[]; updatedAt?: number }

export async function loadState(): Promise<SearchState> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const request = db.transaction('state').objectStore('state').get('state')
    request.onsuccess = () => resolve((request.result as SearchState | undefined) ?? {})
    request.onerror = () => reject(request.error)
  })
}

export async function saveState(state: SearchState) {
  const db = await open()
  const transaction = db.transaction('state', 'readwrite')
  transaction.objectStore('state').put(state, 'state')
  await done(transaction)
}

// --- Search -----------------------------------------------------------------------------------------------

export type SearchOptions = {
  query: string
  wholeWord: boolean
  caseSensitive: boolean
  diacritics: boolean
  urlPart: string
  scopes: Scope[]
}

export type Hit = { location: string; before: string; match: string; after: string }
export type SearchResult = { page: StoredPage; count: number; hits: Hit[] }
export type SearchReport = { results: SearchResult[]; searched: number; matchedPages: number; occurrences: number; skipped: number }

/** Folds case and optionally diacritics, keeping one output character per input character so offsets stay valid. */
/** Folds compatibility variants (O₂ → O2, ² → 2, ligatures, full-width forms), case and diacritics
 * without changing character offsets, so matches map back onto the original text. */
function foldCharacter(character: string, caseSensitive: boolean, diacritics: boolean) {
  let folded = character.normalize('NFKC')
  if (folded.length !== character.length) folded = character
  if (!caseSensitive) {
    const lower = folded.toLowerCase()
    if (lower.length === folded.length) folded = lower
  }
  if (!diacritics) {
    const plain = folded.normalize('NFD').replace(/\p{M}/gu, '')
    if (plain.length === folded.length) folded = plain
  }
  return folded
}

function fold(value: string, caseSensitive: boolean, diacritics: boolean) {
  let result = value.normalize('NFKC')
  if (!caseSensitive) result = result.toLowerCase()
  if (!diacritics) result = result.normalize('NFD').replace(/\p{M}/gu, '')
  if (result.length === value.length) return result
  return Array.from(value, (character) => foldCharacter(character, caseSensitive, diacritics)).join('')
}

const wordCharacter = /[\p{L}\p{N}_]/u

function fields(page: StoredPage, scopes: Set<Scope>) {
  const result: { location: string; text: string }[] = []
  const sectionHeadings = new Map<string, number>()
  if (scopes.has('text')) {
    for (const { heading, level, text } of page.sections ?? []) {
      if (heading) {
        result.push({ location: `Text · nadpis H${level ?? '?'}`, text: heading })
        sectionHeadings.set(heading, (sectionHeadings.get(heading) ?? 0) + 1)
      }
      if (text) result.push({ location: heading ? `Text · sekce „${heading}“` : 'Text · úvod stránky', text })
    }
  }
  if (scopes.has('layout') && page.layout) result.push({ location: 'Hlavička, menu a patička', text: page.layout })
  if (scopes.has('meta')) for (const { name, value } of page.meta ?? []) result.push({ location: `Metadata · ${name}`, text: value })
  if (scopes.has('headings')) {
    for (const { level, text } of page.headings ?? []) {
      // Headings already searched as visible text are not counted twice.
      const remaining = sectionHeadings.get(text) ?? 0
      if (remaining) sectionHeadings.set(text, remaining - 1)
      else result.push({ location: `Nadpis H${level}`, text })
    }
  }
  if (scopes.has('alts')) for (const alt of page.alts ?? []) result.push({ location: 'ALT obrázku', text: alt })
  if (scopes.has('structured')) {
    for (const block of page.structured ?? []) {
      const [type, text = ''] = block.split('\u0000')
      result.push({ location: `Strukturovaná data · ${type}`, text })
    }
  }
  return result
}

export function search(pages: StoredPage[], options: SearchOptions, maxHits = 20): SearchReport {
  const query = collapse(options.query)
  const needle = fold(query, options.caseSensitive, options.diacritics)
  const urlPart = options.urlPart.trim().toLowerCase()
  const scopes = new Set(options.scopes)
  const inScope = pages.filter(({ url }) => !urlPart || url.toLowerCase().includes(urlPart))
  const loaded = inScope.filter(({ status }) => status === 'ok')
  const results: SearchResult[] = []
  let occurrences = 0
  if (!needle) return { results, searched: loaded.length, matchedPages: 0, occurrences: 0, skipped: inScope.length - loaded.length }

  for (const page of loaded) {
    let count = 0
    const hits: Hit[] = []
    for (const { location, text } of fields(page, scopes)) {
      const haystack = fold(text, options.caseSensitive, options.diacritics)
      for (let index = haystack.indexOf(needle); index !== -1; index = haystack.indexOf(needle, index + needle.length)) {
        const end = index + needle.length
        if (options.wholeWord && (wordCharacter.test(text[index - 1] ?? '') || wordCharacter.test(text[end] ?? ''))) continue
        count++
        if (hits.length < maxHits) {
          const start = Math.max(0, index - 80)
          const stop = Math.min(text.length, end + 80)
          hits.push({
            location,
            before: (start > 0 ? '…' : '') + text.slice(start, index).replace(/^\S*\s/, start > 0 ? '' : '$&'),
            match: text.slice(index, end),
            after: text.slice(end, stop).replace(/\s\S*$/, stop < text.length ? '' : '$&') + (stop < text.length ? '…' : ''),
          })
        }
      }
    }
    if (count) {
      results.push({ page, count, hits })
      occurrences += count
    }
  }
  results.sort((left, right) => right.count - left.count || left.page.url.localeCompare(right.page.url))
  return { results, searched: loaded.length, matchedPages: results.length, occurrences, skipped: inScope.length - loaded.length }
}

function csvCell(value: string | number) {
  const text = String(value)
  return /[",\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function resultsCsv(report: SearchReport, options: SearchOptions) {
  const rows = [['URL', 'Title', 'Počet výskytů', 'Umístění', 'Úryvek', 'Načteno', 'Zdroj obsahu']]
  for (const { page, count, hits } of report.results) {
    const fetched = page.fetchedAt ? new Date(page.fetchedAt).toISOString() : ''
    if (!hits.length) rows.push([page.url, page.title ?? '', String(count), '', '', fetched, 'HTML'])
    for (const hit of hits) rows.push([page.url, page.title ?? '', String(count), hit.location, `${hit.before}${hit.match}${hit.after}`, fetched, 'HTML'])
  }
  const header = `# Hledaný výraz: ${options.query}; prohledáno URL: ${report.searched}; neprohledáno nebo nedostupné: ${report.skipped}`
  return '﻿' + [header, ...rows.map((row) => row.map(csvCell).join(','))].join('\r\n')
}

// --- Data Bridge ------------------------------------------------------------------------------------------

export type FetchedPage = { finalUrl: string; status: number; contentType: string; body: string }
export class FetchError extends Error {
  constructor(message: string, readonly kind: 'blocked' | 'error' | 'stopped', readonly status?: number) {
    super(message)
  }
}

let nextFetch = 0

export function requestSitePage(port: chrome.runtime.Port, url: string, signal: AbortSignal): Promise<FetchedPage> {
  const id = ++nextFetch
  return new Promise((resolve, reject) => {
    signal.throwIfAborted()
    function cleanup() {
      port.onMessage.removeListener(onMessage)
      port.onDisconnect.removeListener(disconnected)
      signal.removeEventListener('abort', stopped)
    }
    function disconnected() {
      cleanup()
      reject(new FetchError('Data Bridge se odpojil.', 'stopped'))
    }
    function stopped() {
      cleanup()
      reject(new FetchError('Sběr byl zastaven.', 'stopped'))
    }
    function onMessage(message: { type: string; id: number; page?: FetchedPage; error?: string; kind?: FetchError['kind']; status?: number }) {
      if (message.type !== 'AXO_SITE_RESULT' || message.id !== id) return
      cleanup()
      if (message.page) resolve(message.page)
      else reject(new FetchError(message.error ?? 'Stránku se nepodařilo načíst.', message.kind ?? 'error', message.status))
    }
    port.onMessage.addListener(onMessage)
    port.onDisconnect.addListener(disconnected)
    signal.addEventListener('abort', stopped, { once: true })
    try {
      port.postMessage({ type: 'AXO_SITE_FETCH', id, url })
    } catch {
      disconnected()
    }
  })
}

/** Reads robots.txt and every sitemap it lists, including nested sitemap indexes. */
export async function readSitemaps(port: chrome.runtime.Port, signal: AbortSignal, progress: (read: number) => void) {
  const robots = await requestSitePage(port, `https://${allowedHost}/robots.txt`, signal)
  const queue = Array.from(robots.body.matchAll(/^\s*sitemap\s*:\s*(\S+)/gim), (match) => match[1])
  queue.push(`https://${allowedHost}/sitemap.xml`)
  const seen = new Set<string>()
  const urls = new Set<string>()
  const failed: string[] = []
  while (queue.length && seen.size < 50) {
    const sitemap = eligibleUrl(queue.shift()!)
    if (!sitemap || seen.has(sitemap)) continue
    seen.add(sitemap)
    try {
      const { body } = await requestSitePage(port, sitemap, signal)
      const parsed = parseSitemap(body)
      queue.push(...parsed.sitemaps)
      for (const url of parsed.urls) {
        const eligible = eligibleUrl(url)
        if (eligible) urls.add(eligible)
      }
    } catch (error) {
      if (error instanceof FetchError && error.kind === 'stopped') throw error
      failed.push(sitemap)
    }
    progress(seen.size)
  }
  return { sitemaps: Array.from(seen), failed, urls: Array.from(urls) }
}

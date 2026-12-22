import type { BridgePort } from '../../core/bridge/bridge'
import { FetchError, requestSitePage } from '../../core/bridge/sitePages'
import type { StoredPage } from '../../core/data/pages'
import { collapse } from '../../core/collector/html'
import { safeIndexAddress, protection } from '../../core/data/identity'
import { o2 } from '../../core/domains/o2'
import { attemptLabel, freshnessLabel, pageFreshness } from '../../core/collector/freshness'

/** Local full-text search over pages fetched by Data Bridge and stored in the shared AXO database. */

export const allowedHost = o2.hosts[0]

export type { PageStatus, Section, StoredPage } from '../../core/data/pages'
export { clearPages, loadPages, loadState, savePages, saveState, type SearchState } from '../../core/data/pages'

export type Scope = 'text' | 'layout' | 'meta' | 'headings' | 'alts' | 'structured'
export const scopeLabels: Record<Scope, string> = {
  text: 'Viditelný text', layout: 'Hlavička, menu a patička', meta: 'Metadata', headings: 'Nadpisy',
  alts: 'ALT texty', structured: 'Strukturovaná data',
}

// --- Parsing: shared with the AXO Collector (src/core/collector/html.ts) -----------------------------------

export { collapse, parsePage } from '../../core/collector/html'

// --- Sitemaps and URLs ------------------------------------------------------------------------------------

/** Public pages of www.o2.cz only (O2 domain adapter); private, order and account areas are never collected. */
export function eligibleUrl(value: string): string | undefined {
  try {
    const url = new URL(value.trim())
    if (!o2.isPublicUrl(url)) return undefined
    url.hash = ''
    // The full address becomes the index key. Dropping a query here would index a different page.
    if (!safeIndexAddress(url.href)) return undefined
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

// --- Local index (stored in the shared AXO database, src/core/data) -----------------------------------

export type SearchIndex =
  | { status: 'loading' | 'unavailable' }
  | { status: 'available'; indexed: number; total: number }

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
/** `stale` and `partial` count searched URLs whose content is older than the newest attempt or incomplete (P0.3). */
export type SearchReport = { results: SearchResult[]; searched: number; matchedPages: number; occurrences: number; skipped: number; stale: number; partial: number }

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
  const loaded = inScope.filter(page => page.protection === protection && page.status === 'ok' && safeIndexAddress(page.url))
  const results: SearchResult[] = []
  let occurrences = 0
  const stale = loaded.filter(page => pageFreshness(page) === 'stale').length
  const partial = loaded.filter(page => page.completeness === 'partial').length
  if (!needle) return { results, searched: loaded.length, matchedPages: 0, occurrences: 0, skipped: inScope.length - loaded.length, stale, partial }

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
  return { results, searched: loaded.length, matchedPages: results.length, occurrences, skipped: inScope.length - loaded.length, stale, partial }
}

function csvCell(value: string | number) {
  const text = String(value)
  return /[",\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function resultsCsv(report: SearchReport, options: SearchOptions) {
  const rows = [['URL', 'Title', 'Počet výskytů', 'Umístění', 'Úryvek', 'Data z', 'Stav dat', 'Úplnost', 'Poslední pokus', 'Výsledek pokusu', 'Zdroj obsahu']]
  const iso = (at?: number) => at ? new Date(at).toISOString() : ''
  for (const { page, count, hits } of report.results) {
    if (page.protection !== protection || !safeIndexAddress(page.url)) continue
    const state = [freshnessLabel[pageFreshness(page)], page.completeness === 'partial' ? 'Částečná' : page.completeness === 'complete' ? 'Úplná' : 'Neověřeno',
      iso(page.attempt?.at), page.attempt ? attemptLabel(page.attempt) : page.status === 'ok' ? 'neověřeno (data před P0.3)' : '']
    if (!hits.length) rows.push([page.url, page.title ?? '', String(count), '', '', iso(page.fetchedAt), ...state, 'HTML'])
    for (const hit of hits) rows.push([page.url, page.title ?? '', String(count), hit.location, `${hit.before}${hit.match}${hit.after}`, iso(page.fetchedAt), ...state, 'HTML'])
  }
  const header = `# Hledaný výraz: ${options.query}; prohledáno URL: ${report.searched}; neprohledáno nebo nedostupné: ${report.skipped}` +
    `; z prohledaných starší data: ${report.stale}; částečná data: ${report.partial}`
  return '﻿' + [header, ...rows.map((row) => row.map(csvCell).join(','))].join('\r\n')
}

/** Reads robots.txt and every sitemap it lists, including nested sitemap indexes. */
export async function readSitemaps(port: BridgePort, signal: AbortSignal, progress: (read: number) => void) {
  const robots = await requestSitePage(port, o2.crawl.robots, signal)
  const queue = Array.from(robots.body.matchAll(/^\s*sitemap\s*:\s*(\S+)/gim), (match) => match[1])
  queue.push(o2.crawl.sitemap)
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
      // Without access to the site no sitemap can be read; the reason is reported instead.
      if (error instanceof FetchError && (error.kind === 'stopped' || error.kind === 'access')) throw error
      failed.push(sitemap)
    }
    progress(seen.size)
  }
  return { sitemaps: Array.from(seen), failed, urls: Array.from(urls) }
}

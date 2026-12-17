import type { LinkCheck } from './linkCheck'
import type { PageMetadata } from '../../core/bridge/bridge'
import { isPageContent } from '../../core/collector/relevance'

export const places = { main: 'Tělo stránky', mega: 'Mega menu', header: 'Hlavička', footer: 'Patička', unknown: 'Nezařazeno' }
export const localFindings = {
  empty: 'Prázdný cíl', placeholder: 'Kotva # bez doložené akce', name: 'Možná chybí přístupný název', fragment: 'Kotva v zachycené stránce nenalezena',
  http: 'Nešifrované HTTP',
}
export const findings = {
  ...localFindings, redirect: 'Přesměrování', broken: 'Nefunkční cíl',
}
export type LinkData = Pick<PageMetadata, 'url' | 'links' | 'linkDetails' | 'otherLinks' | 'diagnostics'> & { finalUrl?: string }
type Detail = NonNullable<LinkData['linkDetails']>[number]

export function linkRows(data: LinkData, result?: (url: string, detail: Detail) => LinkCheck | undefined) {
  const origin = new URL(data.finalUrl || data.url).origin
  const counts = new Map<string, number>()
  const urls = data.links.concat((data.otherLinks ?? []).map(() => ''))
  const rows = urls.map((url, index) => {
    const evidence = index < data.links.length ? data.linkDetails?.[index] : data.otherLinks?.[index - data.links.length]
    const detail = evidence?.url === url ? evidence : undefined
    const display = detail?.display || url
    if (url) counts.set(display, (counts.get(display) ?? 0) + 1)
    // A redacted variant can share its request key with a checked public page.
    const check = detail?.exact === true ? result?.(url, detail) : undefined
    const issues: (keyof typeof findings)[] = []
    // #86 F5: `href="#"` without a declared action is a placeholder whose script AXO cannot verify, not an empty href.
    if (detail?.emptyTarget) issues.push(url ? 'placeholder' : 'empty')
    if (detail?.missingName) issues.push('name')
    if (detail?.missingFragment) issues.push('fragment')
    if (url.startsWith('http:')) issues.push('http')
    if (check?.state === 'redirect') issues.push('redirect')
    if (check?.state === 'notfound' || (check?.state === 'error' && check.status && check.status >= 500)) issues.push('broken')
    return { index, position: detail?.position ?? index, url, display, detail, check, issues, location: detail?.location ?? 'unknown',
      kind: !url ? 'other' : new URL(url).origin === origin ? 'internal' : 'external' }
  })
  return rows.sort((a,b) => a.position - b.position).map(row => ({ ...row, count: counts.get(row.display) }))
}
export type LinkRow = ReturnType<typeof linkRows>[number]
export const initial = { kind: 'all', place: 'all', issue: 'all', query: '', unique: false }

export function filterRows(rows: LinkRow[], filters: typeof initial) {
  const { kind, place, issue, unique } = filters
  const query = filters.query.trim().toLowerCase()
  const seen = new Set<string>()
  return rows.filter(row => {
    if (kind === 'cta' ? !row.detail?.cta : kind !== 'all' && kind !== row.kind) return false
    if (place !== 'all' && (place === 'content' ? !isPageContent(row.detail) : place !== row.location)) return false
    if (issue === 'any' ? !row.issues.length : issue !== 'all' && !row.issues.some(key => key === issue)) return false
    if (query && ![row.display, row.detail?.anchor, row.detail?.cmsId, row.detail?.rel, row.detail?.target]
      .some(value => value?.toLowerCase().includes(query))) return false
    if (unique && (!row.url || seen.has(row.display))) return false
    seen.add(row.display)
    return true
  })
}

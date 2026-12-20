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
    // A masked query, shortened path or legacy URL cannot prove target identity.
    const targetKey = url && detail?.display && !display.includes('…') ? display : undefined
    if (targetKey) counts.set(targetKey, (counts.get(targetKey) ?? 0) + 1)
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
    // #94 I6: a same-page fragment ("Kotva") is its own property and type.
    // The request address carries no fragment; the presented target keeps it.
    const target = url && URL.canParse(display) ? new URL(display) : undefined
    const page = new URL(data.finalUrl || data.url)
    const anchor = !!target?.hash && target.origin + target.pathname.replace(/\/$/, '') === page.origin + page.pathname.replace(/\/$/, '')
    return { index, position: detail?.position ?? index, url, display, targetKey, detail, check, issues, anchor, location: detail?.location ?? 'unknown',
      kind: !url ? 'other' : new URL(url).origin === origin ? 'internal' : 'external' }
  })
  return rows.sort((a,b) => a.position - b.position).map(row => ({ ...row, count: row.targetKey ? counts.get(row.targetKey) : undefined }))
}
export type LinkRow = ReturnType<typeof linkRows>[number]
export const initial = { kind: 'all', place: 'all', issue: 'all', query: '', unique: false, scope: 'all' as 'content' | 'all' }
/** #94 I6: link properties offered as a filter beside the Preflight findings. */
export const properties = { anchor: 'Kotvy na stránce', notext: 'Bez textu', nofollow: 'rel nofollow' }
function hasProperty(row: LinkRow, issue: string) {
  if (issue === 'anchor') return row.anchor
  if (issue === 'notext') return !!row.detail && !row.detail.anchor.trim()
  if (issue === 'nofollow') return /\bnofollow\b/i.test(row.detail?.rel ?? '')
  return row.issues.some(key => key === issue)
}

export function filterRows(rows: LinkRow[], filters: typeof initial) {
  const { kind, place, issue, unique } = filters
  const query = filters.query.trim().toLowerCase()
  const seen = new Set<string>()
  return rows.filter(row => {
    if (kind === 'cta' ? !row.detail?.cta : kind !== 'all' && kind !== row.kind) return false
    if (place !== 'all' && (place === 'content' ? !isPageContent(row.detail) : place !== row.location)) return false
    if (filters.scope === 'content' && !isPageContent(row.detail)) return false
    if (issue === 'any' ? !row.issues.length : issue !== 'all' && !hasProperty(row, issue)) return false
    if (query && ![row.display, row.detail?.anchor, row.detail?.cmsId, row.detail?.rel, row.detail?.target]
      .some(value => value?.toLowerCase().includes(query))) return false
    if (unique) {
      if (!row.targetKey || seen.has(row.targetKey)) return false
      seen.add(row.targetKey)
    }
    return true
  })
}

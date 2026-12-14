import type { PageMetadata } from '../../core/bridge/bridge'

type Heading = PageMetadata['headings'][number]
export type HeadingRow = { heading: Heading; issues: string[] }

/**
 * #56: the presented headings in DOM order with their structural findings. A skipped level is a step down
 * by more than one level from the previous heading (H2 → H4); going back up is fine. More H1 are a structural
 * notice, not an SEO error. Without complete heading evidence a missing H1 is never reported as absent.
 * `all` is the complete collected list, including headings outside the page content (#32).
 */
export function headingStructure(headings: Heading[], all: Heading[], complete: boolean) {
  const h1 = headings.filter(h => h.level === 1).length
  const rows: HeadingRow[] = headings.map((heading, i) => {
    const issues: string[] = []
    const previous = headings[i - 1]
    if (previous && heading.level > previous.level + 1) issues.push(`Přeskočená úroveň H${previous.level} → H${heading.level}`)
    if (!heading.text && !heading.textUnavailable) issues.push('Prázdný nadpis')
    if (heading.level === 1 && h1 > 1) issues.push('Více H1')
    return { heading, issues }
  })
  const notices: string[] = []
  if (!headings.length) notices.push(complete ? 'Obsah stránky nemá žádné nadpisy.' : 'Nadpisy nejsou v této evidenci úplné, absenci nelze potvrdit.')
  else if (!h1) notices.push(!complete ? 'H1 v dostupné evidenci chybí. Evidence nadpisů je částečná, absenci nelze potvrdit.'
    : all.some(h => h.level === 1 && h.global) ? 'H1 je jen mimo obsah stránky (skrytý prvek nebo navigace).' : 'Stránka nemá H1.')
  if (h1 > 1) notices.push(`Více H1 (${h1}). Strukturální upozornění, nemusí jít o chybu SEO.`)
  const skipped = rows.filter(r => r.issues.some(i => i.startsWith('Přeskočená'))).length
  if (skipped) notices.push(`Přeskočené úrovně · ${skipped}`)
  const empty = rows.filter(r => r.issues.includes('Prázdný nadpis')).length
  if (empty) notices.push(`Prázdné nadpisy · ${empty}`)
  return { rows, notices, h1 }
}

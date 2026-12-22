import type { LinkDetail } from '../../../extension/protocol'
import { privateText } from './privacy'
import { buttonCmsId } from '../domains/inspect'
import { adapterFor, componentIdentity } from '../domains'

// Keep only findings, never the referenced label, raw href or fragment.
export function linkDiagnostics(element: Element, page: string, url: string, base = element.ownerDocument.baseURI) {
  const href = element.getAttribute('href')?.trim() ?? ''
  // Keep the occurrence, never an action payload, phone number, or email address from href.
  const other = !url ? { display: !href ? 'Prázdné href' : /^(mailto|tel|sms|ftp|javascript|data):/i.exec(href)?.[1]?.toLowerCase()
    ? href.split(':', 1)[0].toLowerCase() + ':…' : 'Jiný nebo neplatný cíl', emptyTarget: !href } : {}
  if (privateText(element)) return other
  const doc = element.ownerDocument
  const address = new URL(page)
  const rules = adapterFor(address.hostname)?.componentRules
  const classes = Array.from(element.classList)
  const identity = rules && componentIdentity(rules, {
    id: element.id, classes, index: 0,
    trackingId: buttonCmsId(rules, classes, rules.trackingAttribute ? element.getAttribute(rules.trackingAttribute) : null),
  })
  const labelled = element.getAttribute('aria-labelledby')?.trim().split(/\s+/).some(id => {
    const node = doc.getElementById(id)
    return node && !privateText(node) && (node.textContent?.trim() || node.getAttribute('aria-label')?.trim())
  })
  // Conservative DOM heuristic, not a browser accessibility tree computation.
  const hidden = '[hidden], [aria-hidden="true" i], script, style, template'
  const walker = doc.createTreeWalker(element, NodeFilter.SHOW_TEXT)
  let hasText = false
  while (walker.nextNode()) {
    if (walker.currentNode.textContent?.trim() && !walker.currentNode.parentElement?.closest(hidden)) {
      hasText = true
      break
    }
  }
  const named = labelled || hasText || element.getAttribute('alt')?.trim() ||
    element.getAttribute('aria-label')?.trim() || element.getAttribute('title')?.trim() ||
    Array.from(element.querySelectorAll('img[alt], [aria-label]')).some(node =>
      !node.closest(hidden) && (node.getAttribute('alt')?.trim() || node.getAttribute('aria-label')?.trim()))

  let missingFragment = false
  try {
    const target = new URL(href, base)
    const fragment = decodeURIComponent(target.hash.slice(1))
    address.hash = target.hash = ''
    if (target.href === address.href && fragment && !/^top$/i.test(fragment) && !fragment.includes(':~:')) {
      missingFragment = !doc.getElementById(fragment) && !Array.from(doc.getElementsByName(fragment)).some(n => n.localName === 'a')
    }
  } catch { /* Invalid base or encoding is not evidence of a missing target. */ }

  // #86 F5: an anchor without a destination that declares its scripted action in ARIA (e.g. „Zobrazit vše“ with
  // aria-expanded) is a toggle or a popup trigger, not an empty target. Same reading as controls (controlOf).
  // An empty href="" stays an empty target (it reloads the page), as counted in diagnostics.emptyLinks.
  const placeholder = href === '#' || /^javascript:/i.test(href)
  const popup = element.getAttribute('aria-haspopup')
  const action = !placeholder ? undefined : popup && !/^false$/i.test(popup) ? 'popup' as const
    : element.hasAttribute('aria-expanded') || element.hasAttribute('aria-pressed') ? 'toggle' as const : undefined
  return {
    ...other,
    ...(action ? { action } : {}),
    ...(identity && identity.kind === 'real' ? { cmsId: identity.id } : {}),
    ...(!named && !element.closest('[hidden], [aria-hidden="true" i]') ? { missingName: true } : {}),
    ...(missingFragment ? { missingFragment: true } : {}),
    ...(href === '#' && !action ? { emptyTarget: true } : {}),
  }
}

// Preserve the HTTP-only contract and locator indices used by Overview, X-Ray and older records.
export function splitLinks(rows: LinkDetail[]) {
  const linkDetails: LinkDetail[] = []
  const otherLinks: LinkDetail[] = []
  rows.forEach((row, position) => {
    row.position = position
    if (row.url) linkDetails.push(row)
    else otherLinks.push(row)
  })
  return { linkDetails, otherLinks }
}

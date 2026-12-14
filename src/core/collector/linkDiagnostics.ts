import { adapterFor, componentIdentity } from '../domains'

// Keep only findings, never the referenced label, raw href or fragment.
export function linkDiagnostics(element: Element, page: string, url: string, base = element.ownerDocument.baseURI) {
  if (!url || element.closest('form, [contenteditable]')) return {}
  const doc = element.ownerDocument
  const address = new URL(page)
  const rules = adapterFor(address.hostname)?.componentRules
  const identity = rules && element.id && componentIdentity(rules, {
    id: element.id, classes: Array.from(element.classList), index: 0,
  })
  const labelled = element.getAttribute('aria-labelledby')?.trim().split(/\s+/).some(id => {
    const node = doc.getElementById(id)
    return node?.textContent?.trim() || node?.getAttribute('aria-label')?.trim()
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
  const named = labelled || hasText ||
    element.getAttribute('aria-label')?.trim() || element.getAttribute('title')?.trim() ||
    Array.from(element.querySelectorAll('img[alt], [aria-label]')).some(node =>
      !node.closest(hidden) && (node.getAttribute('alt')?.trim() || node.getAttribute('aria-label')?.trim()))

  const href = element.getAttribute('href')?.trim() ?? ''
  let missingFragment = false
  try {
    const target = new URL(href, base)
    const fragment = decodeURIComponent(target.hash.slice(1))
    address.hash = target.hash = ''
    if (target.href === address.href && fragment && !/^top$/i.test(fragment) && !fragment.includes(':~:')) {
      missingFragment = !doc.getElementById(fragment) && !Array.from(doc.getElementsByName(fragment)).some(n => n.localName === 'a')
    }
  } catch { /* Invalid base or encoding is not evidence of a missing target. */ }

  return {
    ...(identity && identity.kind === 'real' ? { cmsId: identity.id } : {}),
    ...(!named && !element.closest('[hidden], [aria-hidden="true" i]') ? { missingName: true } : {}),
    ...(missingFragment ? { missingFragment: true } : {}),
    ...(href === '#' ? { emptyTarget: true } : {}),
  }
}

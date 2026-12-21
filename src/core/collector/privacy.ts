// The same boundary applies to inert HTML, the live DOM and on-demand evidence.
// A false island inside an editor does not make its contents public.
export const protectedSelector = 'form, [form], [contenteditable], textarea, select, option, optgroup, datalist, output, [role="textbox" i], [role="searchbox" i]'
const opaque = 'script, style, noscript, template, iframe, object, canvas, input[type="hidden" i]'
const excluded = protectedSelector + ', ' + opaque

export function protectedElement(element: Element) {
  return !!element.closest(protectedSelector)
}

export function privateText(element: Element) {
  return !!(element.closest(excluded) || element.querySelector(excluded))
}

// Use the native reading for ordinary elements. For a mixed parent, skip the
// protected subtree BEFORE reading any text, including indirectly via a label.
export function publicText(element: Element, rendered = false): string {
  if (element.closest(excluded)) return ''
  if (!element.querySelector(excluded)) {
    return rendered && element instanceof HTMLElement && element.isConnected ? element.innerText : element.textContent ?? ''
  }
  const visible = rendered && element.checkVisibility({ checkVisibilityCSS: true })
  const walker = element.ownerDocument.createTreeWalker(element, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (node.nodeType === Node.TEXT_NODE) return NodeFilter.FILTER_ACCEPT
      const child = node as Element
      return child.matches(excluded) || (visible && getComputedStyle(child).display === 'none')
        ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP
    },
  })
  const parts: string[] = []
  while (walker.nextNode()) parts.push(walker.currentNode.nodeValue ?? '')
  return parts.join(' ').replace(/\s+/g, ' ').trim()
}

export function publicAttribute(element: Element | null | undefined, name: string) {
  return element && !protectedElement(element) ? element.getAttribute(name) : null
}

export function publicTitle(doc: Document) {
  const title = doc.querySelector('title')
  return title && privateText(title) ? '' : doc.title
}

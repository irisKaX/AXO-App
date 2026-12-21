import { storableCanonical, structuredAddress } from '../data/identity'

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

// Scrub addresses before clipping text. A URL may be quoted or embedded in
// prose. Punctuation alone does not turn a word into a relative reference.
export function publicUrls(value: string, structured = false) {
  if (/^\s*(?:javascript:|blob:|file:|data:[^\s,]*,)/i.test(value) || (structured && /^\s*data:/i.test(value))) return ''
  if (!/[?#]|\/\//.test(value)) return value
  const clean = structured ? structuredAddress : storableCanonical
  return value.replace(/[^\s<>"'“”]+/g, raw => {
    const start = raw.search(/(?:https?:)?\/\//i)
    const marker = raw.search(/[?#]/)
    if (start >= 0 && (marker < 0 || start < marker)) {
      const closing = raw[start - 1] === '(' ? raw.match(/\)[.,;:!?]*$/)?.[0] ?? '' : ''
      const address = raw.slice(start, raw.length - closing.length)
      const relative = address.startsWith('//')
      const url = clean(relative ? 'https:' + address : address)
      return raw.slice(0, start) + (url && url.length <= 2048 ? (relative ? url.slice(6) : url) : '') + closing
    }
    if (marker < 0 || marker === raw.length - 1) return raw
    const path = raw.slice(0, marker)
    const tail = raw.slice(marker)
    const address = path.includes('/') || /\.[a-z\d]{2,}$/i.test(path) ||
      tail.includes('=') || /^\?[\w%]/.test(raw)
    if (!address) return raw
    const suffix = clean('https://invalid.test/' + tail)
    return path + (suffix ? new URL(suffix).search : '')
  })
}

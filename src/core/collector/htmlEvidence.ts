import { protectedElement, publicUrls } from './privacy'
import { presentTarget } from './linkContext'

/**
 * #63: a short, masked excerpt of one real element's HTML, shown to the user as text and never executed or
 * stored. It proves what the element is (for example `<h4 …>`), not the whole page: limited depth, children,
 * attributes and length. Values that may carry personal data or secrets are masked: event handlers, form
 * values, secret-looking attribute names, parameter values and fragments of addresses, text inside forms
 * and editable areas. Contents of scripts, styles, SVG and embedded documents are left out.
 */
const maxLength = 1500
const maxDepth = 3
const maxChildren = 12
const maxAttributes = 16
const opaque = new Set(['textarea', 'select', 'option', 'output', 'script', 'style', 'noscript', 'template', 'svg', 'math', 'iframe', 'object', 'embed', 'canvas', 'video', 'audio'])
const voids = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'])
// Unknown attributes can contain JSON, CSS, lists of URLs, or arbitrary form data.
function mask(name: string, value: string, base: string) {
  if (/^(href|src)$/i.test(name)) return presentTarget(value, base) || '…'
  if (/^(id|class|role|rel|target|lang|dir|aria-level)$/i.test(name) &&
      /^[a-z0-9_ -]{1,120}$/i.test(value)) return value
  return '…'
}

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const quote = (text: string) => escape(text).replace(/"/g, '&quot;')

/** Returns the excerpt and whether anything was left out. */
export function htmlEvidence(element: Element, base = element.ownerDocument.baseURI) {
  let cut = false
  function open(node: Element) {
    const name = node.localName
    const attributes = Array.from(node.attributes)
    if (attributes.length > maxAttributes) cut = true
    const hidden = protectedElement(node)
    const shown = attributes.slice(0, maxAttributes).map(a => a.value === '' ? ' ' + a.name : ` ${a.name}="${quote(hidden && a.name !== 'href' ? '…' : mask(a.name, a.value, base))}"`)
    return `<${name}${shown.join('')}${attributes.length > maxAttributes ? ' …' : ''}>`
  }
  function write(node: Node, depth: number): string {
    if (node.nodeType === Node.TEXT_NODE) {
      if (node.parentElement && protectedElement(node.parentElement)) return '…'
      const text = publicUrls(node.textContent ?? '').replace(/\s+/g, ' ')
      if (!text.trim()) return text ? ' ' : ''
      if (text.length > 200) cut = true
      return escape(text.length > 200 ? text.slice(0, 200) + '…' : text)
    }
    if (!(node instanceof Element)) return ''
    const name = node.localName
    if (voids.has(name)) return open(node)
    if (opaque.has(name)) return open(node) + '…' + `</${name}>`
    if (depth >= maxDepth && node.childNodes.length) { cut = true; return open(node) + '…' + `</${name}>` }
    const children = Array.from(node.childNodes).filter(child => child.nodeType === Node.ELEMENT_NODE || child.nodeType === Node.TEXT_NODE)
    if (children.length > maxChildren) cut = true
    const inner = children.slice(0, maxChildren).map(child => write(child, depth + 1)).join('') + (children.length > maxChildren ? '…' : '')
    return open(node) + inner + `</${name}>`
  }
  let html = write(element, 0).replace(/ {2,}/g, ' ').trim()
  if (html.length > maxLength) { cut = true; html = html.slice(0, maxLength) + '…' }
  return { html, cut }
}

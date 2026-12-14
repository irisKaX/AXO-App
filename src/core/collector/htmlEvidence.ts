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
const opaque = new Set(['script', 'style', 'noscript', 'template', 'svg', 'math', 'iframe', 'object', 'embed', 'canvas', 'video', 'audio'])
const voids = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'])
const urlAttribute = /^(href|src|action|formaction|poster|cite|data|background|xlink:href|data-[\w-]*(url|href|src|link))$/i
const secretName = /token|secret|passw|auth|session|csrf|xsrf|nonce|signature|credential|api[-_]?key|e-?mail|phone|tel\b|user|customer|account|^value$|^srcdoc$|^integrity$/i

function mask(name: string, value: string, base: string) {
  if (/^on/i.test(name) || secretName.test(name)) return '…'
  if (/^srcset$/i.test(name)) return value.split(',').map(part => {
    const [address, size] = part.trim().split(/\s+/)
    return [presentTarget(address, base) || '…', size].filter(Boolean).join(' ')
  }).join(', ').slice(0, 200)
  if (urlAttribute.test(name)) {
    const scheme = /^\s*([a-z][a-z0-9+.-]*):/i.exec(value)?.[1]?.toLowerCase()
    if (scheme && !['http', 'https'].includes(scheme)) return scheme + ':…'
    if (/^\s*#/.test(value)) return /^#[\w-]{1,64}$/.test(value.trim()) ? value.trim() : '#…'
    return presentTarget(value, base) || '…'
  }
  return value.length > 120 ? value.slice(0, 120) + '…' : value
}

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const quote = (text: string) => escape(text).replace(/"/g, '&quot;')

/** Returns the excerpt and whether anything was left out. */
export function htmlEvidence(element: Element, base = element.ownerDocument.baseURI) {
  let cut = false
  const secret = (node: Element) => Boolean(node.closest('form, [contenteditable]:not([contenteditable="false" i])'))
  function open(node: Element) {
    const name = node.localName
    const attributes = Array.from(node.attributes)
    if (attributes.length > maxAttributes) cut = true
    const shown = attributes.slice(0, maxAttributes).map(a => a.value === '' ? ' ' + a.name : ` ${a.name}="${quote(mask(a.name, a.value, base))}"`)
    return `<${name}${shown.join('')}${attributes.length > maxAttributes ? ' …' : ''}>`
  }
  function write(node: Node, depth: number): string {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = (node.textContent ?? '').replace(/\s+/g, ' ')
      if (!text.trim()) return text ? ' ' : ''
      if (node.parentElement && secret(node.parentElement)) return '…'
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

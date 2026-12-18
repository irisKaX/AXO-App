const main = 'main, [role="main" i], article, [role="article" i]'
const header = 'header, [role="banner" i]'
const footer = 'footer, [role="contentinfo" i]'

// Independent of #32 relevance. A visible product intro can be both header and page content.
export function linkLocation(element: Element) {
  if (element.closest(main)) return 'main'
  for (let node = element.parentElement; node; node = node.parentElement) {
    if (node.matches(footer)) return 'footer'
    if (node.hasAttribute('data-mega-menu') || /(?:^|[\s_-])mega[-_]?menu(?:$|[\s_-])/i.test(
      node.id + ' ' + (node.getAttribute('class') ?? ''))) return 'mega'
    if (node.matches(header)) return 'header'
  }
  return 'unknown'
}

// Never reconstruct a request from a URL after stripping credentials or query. A plain fragment
// (`#section-a123`) is never sent over HTTP, so the document it names is the same request.
// The raw href stays in the source document. Older captures have no positive eligibility flag.
export function linkContext(element: Element, base: string, url: string) {
  const raw = element.getAttribute('href') ?? ''
  const [href, fragment] = raw.split(/#(.*)/s)
  const exact = Boolean(url) && !/[?@%\\\s]/.test(href) && (fragment === undefined || plainFragment.test(fragment)) &&
    !element.closest('form, [contenteditable], [onclick], [download], [ping], [role="button" i]') &&
    new URL(href, base).href === url
  return { location: linkLocation(element), exact, display: presentTarget(raw, base) } as const
}

const plainFragment = /^[\w-]{1,64}$/

/**
 * #36: the one safe presentation of a link target, shared by the X-Ray tooltip, its detail and copy and the
 * Link Inspector. Without credentials; the query and any fragment other than a plain anchor are masked,
 * so tokens and parameter names never appear on screen or in stored evidence. Not a request address: checks use `url` only.
 * Returns '' for anything other than an http(s) target.
 */
export function maskedTarget(href: string, base: string) {
  try {
    const address = new URL(href, base)
    if (!/^https?:$/.test(address.protocol)) return ''
    // The whole query is masked: even parameter names can be private, and the value is stored as evidence.
    const hash = !address.hash ? '' : plainFragment.test(address.hash.slice(1)) ? address.hash : '#…'
    return address.origin + address.pathname + (address.search ? '?…' : '') + hash
  } catch { return '' }
}

// Keep stored evidence bounded. A live X-Ray card can display and copy the full masked path.
export function presentTarget(href: string, base: string) {
  const shown = maskedTarget(href, base)
  return shown.length > 600 ? shown.slice(0, 600) + '…' : shown
}

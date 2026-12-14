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

// Never reconstruct a request from a URL after stripping credentials, query or fragment.
// The raw href stays in the source document. Older captures have no positive eligibility flag.
export function linkContext(element: Element, base: string, url: string) {
  const href = element.getAttribute('href') ?? ''
  const exact = Boolean(url) && !/[?#@%\\\s]/.test(href) &&
    !element.closest('form, [contenteditable], [onclick], [download], [ping], [role="button" i]') &&
    new URL(href, base).href === url
  return { location: linkLocation(element), exact } as const
}

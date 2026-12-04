// Chrome serializes this function for execution in the top frame's isolated world.
/** @param {string} expectedUrl */
export function collectMetadata(expectedUrl) {
  if (location.href !== expectedUrl) return null

  const maxItems = 250
  let truncated = false

  /** @param {string | null | undefined} value */
  function text(value, limit = 2048) {
    const cleaned = (value ?? '').trim()
    if (cleaned.length > limit) truncated = true
    return cleaned.slice(0, limit)
  }

  /** @param {string | null | undefined} value */
  function httpUrl(value) {
    if (!value?.trim()) return ''
    try {
      const url = new URL(value, document.baseURI)
      if (!['http:', 'https:'].includes(url.protocol)) return ''
      url.username = ''
      url.password = ''
      url.search = ''
      url.hash = ''
      return url.href.length <= 2048 ? url.href : ''
    } catch {
      return ''
    }
  }

  /**
   * @template {Element} E
   * @template T
   * @param {string} selector
   * @param {(element: E) => T} read
   */
  function collect(selector, read, limit = maxItems) {
    const elements = document.querySelectorAll(selector)
    if (elements.length > limit) truncated = true
    return Array.from({ length: Math.min(elements.length, limit) }, (_, index) => read(/** @type {E} */ (elements[index])))
  }

  /** @param {string} name */
  function meta(name) {
    return text(document.head?.querySelector(`meta[name="${name}" i]`)?.getAttribute('content'))
  }

  const structured = collect('script[type="application/ld+json" i]', (element) => {
    const source = element.textContent ?? ''
    if (source.length > 24000) {
      truncated = true
      return ''
    }
    try {
      const data = JSON.parse(source, (key, value) => {
        if (/password|credential|secret|token|cookie|authorization|apikey|sessionid/i.test(key)) return undefined
        return typeof value === 'string' && /^https?:\/\//i.test(value) ? httpUrl(value) : value
      })
      return JSON.stringify(data)
    } catch {
      return ''
    }
  }, 20).filter(Boolean)

  return {
    url: httpUrl(location.href),
    title: text(document.title),
    metaTitle: meta('title') || text(document.title),
    description: meta('description'),
    canonical: httpUrl(document.head?.querySelector('link[rel~="canonical" i]')?.getAttribute('href')),
    robots: collect('head meta[name][content]', (element) => ({
      name: text(element.getAttribute('name')), content: text(element.getAttribute('content')),
    })).filter(({ name }) => /^(robots|[\w-]*bot[\w-]*|slurp|baiduspider|yandex)$/i.test(name)),
    headings: collect('h1,h2,h3,h4,h5,h6', (element) => ({
      level: Number(element.tagName[1]), text: element.closest('form, [contenteditable]')
        ? '' : text(/** @type {HTMLElement} */ (element).innerText),
    })),
    links: collect('a[href]', (element) => httpUrl(element.getAttribute('href'))).filter(Boolean),
    images: collect('img', (element) => {
      const image = /** @type {HTMLImageElement} */ (element)
      const source = image.currentSrc || image.getAttribute('src')
      let url = ''
      if (source?.trim()) {
        try {
          const address = new URL(source, document.baseURI)
          if (['http:', 'https:'].includes(address.protocol) && !address.username &&
              !address.password && address.href.length <= 8192) url = address.href
        } catch {
          // Unavailable source.
        }
      }
      const { width, height } = image.getBoundingClientRect()
      return {
        url,
        alt: image.getAttribute('alt') === null ? null : text(image.getAttribute('alt')),
        width: image.naturalWidth || undefined,
        height: image.naturalHeight || undefined,
        renderedWidth: width,
        renderedHeight: height,
        loading: image.loading === 'lazy' ? 'lazy' : 'eager',
      }
    }),
    openGraph: collect('head meta[property^="og:" i], head meta[name^="og:" i]', (element) => {
      const name = text(element.getAttribute('property') || element.getAttribute('name'))
      const value = element.getAttribute('content') ?? ''
      return { name, content: /^https?:\/\//i.test(value) ? httpUrl(value) : text(value) }
    }),
    structured,
    structuredMarkup: collect('[itemscope], [itemprop], [typeof], [property]:not(meta)', (element) => ({
      type: text(element.getAttribute('itemtype') || element.getAttribute('typeof')),
      property: text(element.getAttribute('itemprop') || element.getAttribute('property')),
      value: text(element.getAttribute('content')) ||
        httpUrl(element.getAttribute('href') || element.getAttribute('src')) ||
        text(element.getAttribute('datetime')),
    })),
    truncated,
  }
}

import { linkDiagnostics, splitLinks } from '../src/core/collector/linkDiagnostics'
import { linkContext } from '../src/core/collector/linkContext'
import { hasUrlVariant } from './protocol.js'
import { htmlEvidence } from '../src/core/collector/htmlEvidence'
import { privateText, altDiagnostics, canonicalOf, countLink, documentDiagnostics, hasImageSource, headingName, robotsContent, trackAreas } from '../src/core/collector/diagnostics'
import { componentsOf } from '../src/core/domains/inspect'
import { isGlobalElement, relevanceOf } from '../src/core/collector/relevance'
import { adapterFor } from '../src/core/domains'
import { socialImage } from '../src/core/data/identity'
import { privateEvidence, concealment, controlOf, controlSelector, isCtaLink } from '../src/core/collector/controls'

/** One DOM read for Bridge and X-Ray. Optional bindings never leave the isolated world.
 * @param {string} expectedUrl
 * @param {WeakMap<object, Element>} [bindings]
 * @param {(row: object, element: Element) => void} [remember] Inspector-only identity capture, independent of overlay mode.
 */
export async function collectMetadata(expectedUrl, bindings, remember) {
  if (location.href !== expectedUrl) return null
  /** Element of each collected row, only inside this read (#94 I12: the component that contains an image). */
  const elementOf = new WeakMap()

  /** @template {object} T @param {Element} element @param {T} row @returns {T} */
  function bind(element, row) {
    elementOf.set(row, element)
    bindings?.set(row, element)
    remember?.(row, element)
    return row
  }

  const maxItems = 250
  let cuts = 0

  /** @param {string | null | undefined} value */
  function text(value, limit = 2048) {
    const cleaned = (value ?? '').trim()
    if (cleaned.length > limit) cuts++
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
      if (url.href.length > 2048) { cuts++; return '' }
      return url.href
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
    if (elements.length > limit) cuts++
    return Array.from({ length: Math.min(elements.length, limit) }, (_, index) => read(/** @type {E} */ (elements[index])))
  }

  /** @param {string} name */
  function meta(name) {
    return text(document.head?.querySelector(`meta[name="${name}" i]`)?.getAttribute('content'))
  }

  // Ordinary reads wait for a settled page. X-Ray binds the current document immediately:
  // it must not queue a later extraction after the panel disconnects or access is revoked.
  if (!bindings) await new Promise((resolve) => {
    let quiet = 0
    function finish() {
      clearTimeout(quiet)
      clearTimeout(limit)
      observer.disconnect()
      resolve(undefined)
    }
    function changed() {
      clearTimeout(quiet)
      quiet = setTimeout(finish, 400)
    }
    const observer = new MutationObserver(changed)
    const limit = setTimeout(finish, 1400)
    observer.observe(document.documentElement, {
      subtree: true, childList: true, attributes: true,
      attributeFilter: ['src', 'srcset', 'sizes', 'style', 'class', 'hidden'],
    })
    changed()
  })
  if (location.href !== expectedUrl) return null

  let inlineBytes = 0
  /** @param {string | null | undefined} source */
  function imageUrl(source) {
    if (!source?.trim()) return ''
    if (/^data:image\/[a-z0-9.+-]+[;,]/i.test(source)) {
      if (source.length > 96000 || inlineBytes + source.length > 1024 * 1024) {
        cuts++
        return ''
      }
      inlineBytes += source.length
      return source
    }
    try {
      const address = new URL(source, document.baseURI)
      if (['http:', 'https:'].includes(address.protocol) && !address.username &&
          !address.password && address.href.length <= 8192) return address.href
    } catch {
      // Unavailable source.
    }
    return ''
  }

  /** @param {string} background */
  function backgroundUrls(background) {
    const urls = []
    let depth = 0
    let quoted = false
    let start = 0
    for (let index = 0; index <= background.length; index++) {
      const character = background[index]
      if (character === '\\') { index++; continue }
      if (character === '"') quoted = !quoted
      if (quoted) continue
      if (character === '(') depth++
      if (character === ')') depth--
      if (index === background.length || character === ',' && depth === 0) {
        // Only a computed url() layer identifies one resource; image-set()
        // still serializes its alternatives.
        const match = /^url\("((?:[^"\\]|\\.)*)"\)$/.exec(background.slice(start, index).trim())
        const url = imageUrl(match?.[1].replace(/\\(["\\])/g, '$1'))
        if (url) urls.push(url)
        start = index + 1
      }
    }
    return urls
  }

  /** @param {Element} image */
  function isVisible(image) {
    if (!image.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false
    const box = image.getBoundingClientRect()
    let { left, top, right, bottom } = box
    if (bottom <= top || right <= left) return false
    let fixed = false

    for (let element = /** @type {HTMLElement | null} */ (image); element; element = element.parentElement) {
      const style = getComputedStyle(element)
      if (style.position === 'fixed') fixed = true
      if (style.clip === 'rect(0px, 0px, 0px, 0px)' || style.clipPath === 'inset(50%)') return false
      if (element === image || element === document.scrollingElement) continue
      const horizontal = ['hidden', 'clip'].includes(style.overflowX)
      const vertical = ['hidden', 'clip'].includes(style.overflowY)
      if (!horizontal && !vertical) continue

      const ancestor = element.getBoundingClientRect()
      if (horizontal) {
        left = Math.max(left, ancestor.left)
        right = Math.min(right, ancestor.right)
      }
      if (vertical) {
        top = Math.max(top, ancestor.top)
        bottom = Math.min(bottom, ancestor.bottom)
      }
      if (bottom <= top || right <= left) return false
    }

    if (fixed) return right > 0 && bottom > 0 && left < innerWidth && top < innerHeight
    const root = document.scrollingElement ?? document.documentElement
    return right + scrollX > 0 && bottom + scrollY > 0 &&
      left + scrollX < root.scrollWidth && top + scrollY < root.scrollHeight
  }

  // Every row is kept; rows outside the page's own content are marked for presentation (#32).
  const relevance = relevanceOf(document)
  /** @param {Element} element @param {boolean} [visible] @returns {{ global?: true }} */
  function scope(element, visible) {
    return isGlobalElement(element, relevance, () => visible ?? isVisible(element)) ? { global: true } : {}
  }

  const imageElements = Array.from(document.images)
  if (imageElements.length > maxItems) cuts++
  const candidates = imageElements.slice(0, maxItems).map((image) => ({
    image, visible: isVisible(image), loading: /** @type {'lazy' | 'eager'} */ (image.loading === 'lazy' ? 'lazy' : 'eager'),
  }))

  // Resolve native lazy candidates below the fold without scrolling the page.
  // An auto-size candidate must keep its rendered slot width while eager loading.
  /** @type {(() => void)[]} */
  const restore = []
  /** @param {Element} element @param {string} attribute @param {string} value */
  function temporaryAttribute(element, attribute, value) {
    const previous = element.getAttribute(attribute)
    if (previous === value) return
    element.setAttribute(attribute, value)
    restore.push(() => {
      if (element.getAttribute(attribute) !== value) return
      if (previous === null) element.removeAttribute(attribute)
      else element.setAttribute(attribute, previous)
    })
  }

  for (const { image, visible, loading } of candidates) {
    if (bindings || !visible || loading !== 'lazy' || image.currentSrc) continue
    const sources = image.parentElement?.tagName === 'PICTURE'
      ? Array.from(image.parentElement.querySelectorAll('source')) : []
    for (const candidate of [image, ...sources]) {
      const sizes = candidate.getAttribute('sizes')
      if (sizes && /^auto(?:\s*,|\s*$)/i.test(sizes.trim())) {
        temporaryAttribute(candidate, 'sizes', `${image.getBoundingClientRect().width}px`)
      }
    }
    temporaryAttribute(image, 'loading', 'eager')
  }

  let images
  try {
    if (restore.length) {
      const pending = candidates.filter(({ visible, image }) => visible && !image.currentSrc)
      await Promise.race([
        Promise.allSettled(pending.map(({ image }) => image.decode())),
        new Promise((resolve) => setTimeout(resolve, 1200)),
      ])
    }
    if (location.href !== expectedUrl) return null
    images = candidates.filter(({ image }) => image.isConnected).map(({ image, loading }) => {
      const visible = isVisible(image)
      const { width, height } = image.getBoundingClientRect()
      // A hidden plain img can have a declared source without an active candidate.
      const source = image.currentSrc || (!visible && !image.srcset && image.parentElement?.tagName !== 'PICTURE'
        ? image.getAttribute('src') : '')
      const url = imageUrl(source)
      if (bindings && loading === 'lazy' && !url) cuts++
      return bind(image, {
        url,
        kind: /** @type {const} */ ('image'),
        visible,
        alt: image.getAttribute('alt') === null ? null : text(image.getAttribute('alt')),
        width: image.naturalWidth || undefined,
        height: image.naturalHeight || undefined,
        renderedWidth: width,
        renderedHeight: height,
        loading,
        // #74: a finished load without pixels, and whether the element offers alternative sources.
        ...(url && image.complete && !image.naturalWidth ? { failed: true } : {}),
        ...(image.srcset || image.parentElement?.tagName === 'PICTURE' ? { responsive: true } : {}),
        ...scope(image, visible),
      })
    })
  } finally {
    for (const reset of restore.reverse()) reset()
  }

  /** @type {Element[] | undefined} */
  const componentElements = adapterFor(location.hostname)?.componentRules ? [] : undefined
  const backgrounds = []
  const elements = document.querySelectorAll('html, body, body *')
  const limit = Math.min(elements.length, 12000)
  if (limit < elements.length) cuts++
  for (let index = 0; index < limit; index++) {
    const element = elements[index]
    if (componentElements && (element.hasAttribute('class') || element.id)) componentElements.push(element)
    const urls = backgroundUrls(getComputedStyle(element).backgroundImage)
    if (!urls.length) continue
    const visible = isVisible(element)
    const { width, height } = element.getBoundingClientRect()
    for (const url of urls) {
      backgrounds.push(bind(element, {
        url, kind: /** @type {const} */ ('background'), visible, alt: null,
        renderedWidth: width, renderedHeight: height, ...scope(element, visible),
      }))
    }
  }
  if (backgrounds.length > maxItems) cuts++
  backgrounds.sort((left, right) => Number(right.visible) - Number(left.visible))

  const secretName = /password|credential|secret|token|cookie|authorization|apikey|sessionid/i
  /** Public JSON-LD keeps its query strings; only credentials and secret-looking parameters are removed. */
  /** @param {string} value */
  function structuredUrl(value) {
    try {
      const url = new URL(value, document.baseURI)
      if (!['http:', 'https:'].includes(url.protocol)) return ''
      url.username = ''
      url.password = ''
      for (const name of Array.from(url.searchParams.keys())) {
        if (secretName.test(name)) url.searchParams.delete(name)
      }
      return url.href.length <= 2048 ? url.href : ''
    } catch {
      return ''
    }
  }

  const diagnostics = documentDiagnostics(document)
  if (imageElements.length > maxItems) diagnostics.incomplete.push('images')
  const measure = trackAreas(diagnostics, () => cuts)
  const structured = measure('structured', () => collect('script[type="application/ld+json" i]', (element) => {
    const source = element.textContent ?? ''
    if (source.length > 200000) {
      cuts++
      return ''
    }
    try {
      const data = JSON.parse(source, (key, value) => {
        if (secretName.test(key)) return undefined
        return typeof value === 'string' && /^https?:\/\//i.test(value) ? structuredUrl(value) : value
      })
      return JSON.stringify(data)
    } catch {
      diagnostics.invalidJson++
      return ''
    }
  }, 20).filter(Boolean))

  const beforeOffers = cuts
  // Visible product and tariff cards (O2 d3-tariff components) for comparison with JSON-LD.
  // Some templates keep the component ID and its fields but omit the wrapper class.
  const cards = Array.from(document.querySelectorAll('.d3-tariff, [id^="tariff-a"]')).filter(card =>
    card.matches('.d3-tariff') || (/^tariff-a\d+$/.test(card.id) && !card.closest('.d3-tariff') &&
      !card.querySelector('.d3-tariff') && card.querySelector('.d3-tariff__title')))
  const offers = { components: cards.length, microdata: 0, protected: 0, omitted: 0 }
  if (cards.length > 60) cuts++
  const cardElements = cards.slice(0, 60)
  /** @type {Document | undefined} */
  let sourceDocument
  // Animated counters show 0 until they scroll into view; their target stays in the served HTML.
  if (!bindings && cardElements.some((card) => card.querySelector('.d3-show--number'))) {
    try {
      const response = await fetch(location.href, { credentials: 'same-origin' })
      if (response.ok && /text\/html/i.test(response.headers.get('content-type') ?? '')) {
        sourceDocument = new DOMParser().parseFromString(await response.text(), 'text/html')
      }
    } catch {
      // The counters are reported as unavailable.
    }
    if (location.href !== expectedUrl) return null
  }
  const sourceCards = sourceDocument ? Array.from(sourceDocument.querySelectorAll('.d3-tariff, [id^="tariff-a"]')) : []
  // #74: on www.o2.cz the served HTML is not readable (the request fails even in a normal browser tab). A counter that
  // has finished on the rendered page is evidence too: a non-zero number that is the same in two reads 300 ms apart.
  /** @type {Map<Element, string>} */
  const settled = new Map()
  if (!bindings && !sourceDocument) {
    const counters = cardElements.flatMap((card) => Array.from(card.querySelectorAll('.d3-show--number')))
    const read = () => counters.map(counter => isVisible(counter) ? visibleText(counter) : '')
    if (counters.length) {
      const first = read()
      await new Promise((done) => setTimeout(done, 300))
      if (location.href !== expectedUrl) return null
      read().forEach((value, i) => {
        if (value === first[i] && /^\d[\d ]*$/.test(value) && !/^0+$/.test(value.replace(/ /g, '')) && isVisible(counters[i])) settled.set(counters[i], value)
      })
    }
  }

  /** @param {Element | null | undefined} element */
  function visibleText(element) {
    if (!element || privateEvidence(element)) return ''
    const value = element instanceof HTMLElement && element.isConnected ? element.innerText : element.textContent
    return text(value?.replace(/\s+/g, ' '), 400)
  }

  /** @param {Element} card */
  function productIdentity(card) {
    if (privateEvidence(card)) return {}
    /** @param {string} key @param {string} attribute */
    function identifier(key, attribute) {
      const values = Array.from(card.querySelectorAll('[itemprop~="' + key + '"]'))
        .filter(el => isVisible(el) && !el.closest('[itemprop~="offers"]') &&
          el.closest('.d3-tariff, [itemscope][itemtype*="schema.org/Product"]') === card).map(visibleText)
      const unique = [...new Set([card.getAttribute(attribute), ...values].filter(Boolean))]
      const value = unique[0]
      return unique.length === 1 && value && /^[a-z0-9][a-z0-9._-]{0,79}$/i.test(value) ? { [key]:value } : {}
    }
    return { ...identifier('sku','data-sku'), ...identifier('productID','data-product-id') }
  }

  /** @type {import('./protocol.js').OfferCard[]} */
  const offerCards = cardElements.flatMap((card, index) => {
    // A protected sibling (e.g. the order form) must never be read, but need
    // not suppress a separate, public title and price. Avoid whole-card text.
    const restricted = privateEvidence(card)
    const title = card.querySelector('.d3-tariff__title')
    if (restricted) {
      offers.protected++
      // #86: the protected part (a script, style, template or form) is withheld on purpose. The offer evidence stays
      // complete unless a price, its note or a parameter itself is protected.
      if (Array.from(card.querySelectorAll('.d3-tariff__price-comparison__box, .d3-tariff__price-block, .d3-tariff__price-comparison__legal, .d3-tariff__feature__item'))
        .some(privateEvidence)) cuts++
      if (!title || !visibleText(title) || !isVisible(title)) { offers.omitted++; return [] }
    }
    if (card.querySelectorAll('.d3-tariff__price-comparison__box, .d3-tariff__price-block').length > 12 ||
        card.querySelectorAll('.d3-tariff__price-comparison__legal').length > 6) cuts++
    const candidate = card.id
      ? sourceCards.find((candidate) => candidate.id === card.id)
      : sourceCards.length === cardElements.length ? sourceCards[index] : undefined
    const source = candidate && visibleText(title) && visibleText(candidate.querySelector('.d3-tariff__title')) === visibleText(title)
      ? candidate : undefined
    const tooltips = new Set(Array.from(card.querySelectorAll('.d3-tooltip__tip'), (tip) => visibleText(tip)))
    const lines = restricted ? [] : /** @type {HTMLElement} */ (card).innerText.split('\n').map((line) => text(line.replace(/\s+/g, ' '), 400))
      .filter((line) => line && !tooltips.has(line))
    if (lines.length > 120) { cuts++; lines.length = 120 }
    const numbers = Array.from(card.querySelectorAll('.d3-show--number'))
    const sourceNumbers = source ? Array.from(source.querySelectorAll('.d3-show--number')) : []
    return {
      id: restricted && !/^tariff-a\d+$/.test(card.id) ? '' : text(card.id, 200),
      ...productIdentity(card),
      visible: isVisible(card),
      ...(restricted && { partial: true }),
      title: visibleText(title),
      subtitle: visibleText(title?.nextElementSibling?.matches('.d3-text') ? title.nextElementSibling.firstElementChild?.matches('p, ul, ol')
        ? title.nextElementSibling.firstElementChild : title.nextElementSibling : undefined),
      prices: Array.from(card.querySelectorAll('.d3-tariff__price-comparison__box, .d3-tariff__price-block'))
        .filter(box => !box.querySelector('.d3-tariff__price-comparison__box, .d3-tariff__price-block'))
        .map(box => {
          const label = box.querySelector('.d3-tariff__price-comparison__label, .d3-tariff__price-block__label') ??
            Array.from(box.querySelectorAll('.d3-text')).find(el => isVisible(el) && !el.querySelector('s, del, [itemprop~="price"]') &&
              !/\d\s*(Kč|CZK|€|EUR)/i.test(visibleText(el)))
          const values = Array.from(box.querySelectorAll('strong, [itemprop~="price"], .d3-tariff__price-block__price'))
            .filter(el => !el.closest('s, del, .d3-tooltip__tip, .d3-tariff__price-comparison__legal') && !label?.contains(el))
          const outer = values.filter(el => !values.some(parent => parent !== el && parent.contains(el)))
          const visible = outer.filter(isVisible)
          const current = visible.length === 1 ? visible[0] : outer.length === 1 ? outer[0] : undefined
          const previous = Array.from(box.querySelectorAll('s, del')).filter(isVisible)
          const amount = visibleText(current)
          const sibling = current?.nextElementSibling
          const unit = sibling && isVisible(sibling) ? visibleText(sibling) : ''
          const split = /^\d[\d .,]*$/.test(amount) && /^(?:Kč|CZK|€|EUR)(?:\s*(?:měsíčně|ročně|\/\s*(?:měs\.?|měsíc|rok)))?$/i.test(unit)
          return { current: split ? amount + ' ' + unit : amount, old: previous.length === 1 ? visibleText(previous[0]) : '',
            visible: isVisible(current ?? box), label: label && isVisible(label) ? visibleText(label) : '' }
        }).slice(0, 12),
      priceNotes: Array.from(card.querySelectorAll('.d3-tariff__price-comparison__legal'), visibleText).filter(Boolean).slice(0, 6),
      features: Array.from(card.querySelectorAll('.d3-tariff__feature__item'), (item) => {
        const number = item.querySelector('.d3-tariff__feature__item__number, .d3-tariff__feature__item__value')
        const animated = Boolean(number?.classList.contains('d3-show--number'))
        const counter = animated && number && !privateEvidence(number) && sourceNumbers.length === numbers.length ? sourceNumbers[numbers.indexOf(/** @type {Element} */ (number))] : undefined
        const label = visibleText(item.querySelector('.d3-tariff__feature__item__title, .d3-tariff__feature__item__label') ?? (!number ? item : null))
        const served = counter && label && label === visibleText(counter.closest('.d3-tariff__feature__item')
          ?.querySelector('.d3-tariff__feature__item__title, .d3-tariff__feature__item__label')) ? counter : undefined
        return {
          value: animated ? (served ? text(visibleText(served), 100) : text(settled.get(/** @type {Element} */ (number)), 100)) : visibleText(number),
          label,
          source: /** @type {'page' | 'html' | 'unavailable'} */ (animated ? (served ? 'html' : settled.has(/** @type {Element} */ (number)) ? 'page' : 'unavailable') : 'page'),
        }
      }).slice(0, 24),
      lines,
    }
  })

  // Generic fallback: only explicit Product microdata and visible text within that
  // product. Do not infer price roles or terms from unrelated numbers on the page.
  const products = document.querySelectorAll('[itemscope][itemtype~="https://schema.org/Product"], [itemscope][itemtype~="http://schema.org/Product"]')
  for (const product of products) {
    if (cards.some(card => product.contains(card) || card.contains(product))) continue
    offers.microdata++
    if (offerCards.length >= 60) { cuts++; break }
    const selector = '[itemscope][itemtype*="schema.org/Product"]'
    const title = product.querySelector('[itemprop~="name"]')
    if (!title || title.closest(selector) !== product || !isVisible(title) || privateEvidence(title)) continue
    const prices = Array.from(product.querySelectorAll('[itemprop~="price"]'))
      .filter(el => el.closest(selector) === product && isVisible(el) && !privateEvidence(el))
      .map(el => ({ current: visibleText(el), visible:true, old:'', label:'' })).filter(p => p.current)
    if (prices.length > 12) cuts++
    if (prices.length) offerCards.push({ ...productIdentity(product), id:'', title:visibleText(title), subtitle:'', visible:true, prices:prices.slice(0,12),
      priceNotes:[], features:[], lines:prices.slice(0,12).map(p => p.current) })
  }

  const offerCardsComplete = cuts === beforeOffers && !offers.omitted
  const { linkDetails, otherLinks } = measure('links', () => splitLinks(collect('a[href], area[href]', (element) => {
    const href = element.getAttribute('href') ?? ''
    countLink(diagnostics, href, document.baseURI)
    const url = httpUrl(href)
    return bind(element, {
      url, ...linkContext(element, document.baseURI, url),
      ...linkDiagnostics(element, location.href, url),
      anchor: privateText(element) ? '' : text(element.textContent, 256),
      rel: text(element.getAttribute('rel'), 128), target: text(element.getAttribute('target'), 64),
      ...(isCtaLink(element) ? { cta: true } : {}),
      ...scope(element),
    })
  }, Infinity)))

  /** @type {WeakMap<object, Element>} */
  const componentElement = new WeakMap()
  const components = componentElements ? componentsOf(document, location.hostname, {
    elements: componentElements, limit: maxItems + 1, bind: (row, element) => {
      componentElement.set(row, element)
      bindings?.set(row, element)
      if (scope(element).global) row.global = true
    },
  }) : undefined
  if (components && components.length > maxItems) cuts++
  // #94 I12: the CMS ID of the nearest component with a real ID that contains the image (or is its element); never
  // inferred from position. Only components that are reported count, so both directions agree. Components are read in
  // document order up to a cut (the component limit or the element limit): an image at or after the cut may have a
  // nearer component that was not read, so its link is unverified instead of going to a more distant parent.
  const allImages = [...images, ...backgrounds.slice(0, maxItems)]
  /** @type {Map<Element, string>} */
  const componentOf = new Map()
  for (const row of components?.slice(0, maxItems) ?? []) {
    const element = componentElement.get(row)
    if (element && row.kind === 'real' && row.id) componentOf.set(element, row.id)
  }
  const cut = components && components.length > maxItems ? componentElement.get(components[maxItems])
    : limit < elements.length ? elements[limit] : undefined
  if (components) for (const row of allImages) {
    const element = elementOf.get(row)
    const link = /** @type {{ component?: string, componentUnverified?: true }} */ (row)
    if (!element) continue
    if (cut && (element === cut || cut.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING)) { link.componentUnverified = true; continue }
    for (let node = /** @type {Element | null} */ (element); node; node = node.parentElement) {
      const id = componentOf.get(node)
      if (id) { link.component = id; break }
    }
  }
  const canonical = canonicalOf(document, document.baseURI, diagnostics)
  return {
    diagnostics: { ...diagnostics, offers, offerCardsComplete, images: {
      ...altDiagnostics(images),
      missingSource: candidates.filter(({image}) => image.isConnected && !image.currentSrc && !hasImageSource(image)).length,
      noSource: images.filter(image => !image.url).length,
      noSize: images.filter(image => !image.width || !image.height).length,
    },
      layout: { width: document.documentElement.clientWidth, content: document.documentElement.scrollWidth } },
    ...(components ? { components: components.slice(0, maxItems) } : {}),
    url: httpUrl(location.href),
    // The query is removed from url; this only says whether one existed, so pages that differ only by
    // their query are known to share one url without revealing the query itself.
    hasQuery: hasUrlVariant(location),
    title: measure('title', () => text(document.title)),
    metaTitle: meta('title') || text(document.title),
    description: measure('description', () => meta('description')),
    canonical,
    robots: measure('robots', () => collect('head meta[name][content]', (element) => ({
      name: text(element.getAttribute('name')), content: robotsContent(element.getAttribute('content'), text),
    })).filter(({ name }) => /^(robots|[\w-]*bot[\w-]*|slurp|baiduspider|yandex)$/i.test(name))),
    headings: measure('headings', () => collect('h1,h2,h3,h4,h5,h6', (element) => bind(element, {
      level: Number(element.tagName[1]),
      ...(privateText(element) ? { textUnavailable: true } : {}),
      text: privateText(element)
        ? '' : text(headingName(element, /** @type {HTMLElement} */ (element).innerText)),
      ...(() => { const hidden = concealment(element); return hidden ? { [hidden]: true } : {} })(),
      ...scope(element),
    }))),
    links: linkDetails.map(link => link.url), linkDetails, otherLinks,
    images: allImages,
    ...(components ? { imageComponents: /** @type {const} */ (true) } : {}),
    imageVisibility: /** @type {const} */ (true),
    openGraph: measure('social', () => collect('head meta[property^="og:" i], head meta[name^="og:" i]', (element) => {
      const name = text(element.getAttribute('property') || element.getAttribute('name'))
      const value = (element.getAttribute('content') ?? '').trim()
      if (/^og:image(?::url|:secure_url)?$/i.test(name)) {
        if (value.length > 8192) { cuts++; return { name, content: '' } }
        return socialImage(name, value, true)
      }
      return { name, content: /^https?:\/\//i.test(value) ? httpUrl(value) : text(value) }
    })),
    ...(!bindings && { metaEvidence: Array.from(document.querySelectorAll(
      'head title, head meta[name="description" i], head meta[name="title" i], head meta[name="robots" i], head meta[name="googlebot" i], head link[rel~="canonical" i]'
    )).slice(0,12).map(node => htmlEvidence(node).html) }),
    structured,
    offerCards,
    controls: measure('controls', () => collect(controlSelector, (element) => {
      const visible = element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
      return bind(element, { ...controlOf(element, location.href), visible, ...scope(element, visible) })
    })),
    structuredMarkup: collect('[itemscope], [itemprop], [typeof], [property]:not(meta)', (element) => ({
      type: text(element.getAttribute('itemtype') || element.getAttribute('typeof')),
      property: text(element.getAttribute('itemprop') || element.getAttribute('property')),
      value: text(element.getAttribute('content')) ||
        httpUrl(element.getAttribute('href') || element.getAttribute('src')) ||
        text(element.getAttribute('datetime')),
    })),
    truncated: cuts > 0 || diagnostics.incomplete.length > 0,
  }
}

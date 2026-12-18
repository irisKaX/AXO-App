import { pdfTargets } from '../../tools/pdf/documents'
import { panelTabId } from '../../../extension/tabPanel.js'
import { collectMetadata } from '../../../extension/collect'
import { headingName, privateText } from '../../core/collector/diagnostics'
import { colors, layersOf, type Entry, type Layer } from './layers'
import type { LiveTarget, LocateResult } from './locate'
import { htmlEvidence } from '../../core/collector/htmlEvidence'

type Captured = { ref: WeakRef<Element>; href?: string; base?: string }

declare global {
  interface Window {
    axoContent: { pdfTargets: typeof pdfTargets; read: typeof read; prepare: typeof prepare; locate: typeof locate; evidence: typeof evidence }
    axoLocated?: () => void
    axoCaptures?: Map<string, (Captured | undefined)[]>
  }
}

// A panel connects to this exact document once. Ordinary Collector reads install no listeners.
function prepare(url: string, nonce: string, layer?: Layer) {
  if (location.href !== url || document.hidden) return false
  function accept(port: chrome.runtime.Port) {
    if (port.name !== nonce || port.sender?.id !== chrome.runtime.id ||
        panelTabId(port.sender.url) === undefined || port.sender.tab) return
    clearTimeout(timer)
    chrome.runtime.onConnect.removeListener(accept)
    void inspect(port, url, layer)
  }
  const timer = setTimeout(() => chrome.runtime.onConnect.removeListener(accept), 3000)
  chrome.runtime.onConnect.addListener(accept)
  return true
}

async function inspect(port: chrome.runtime.Port, url: string, initial?: Layer) {
  // One expiring identity for the selected X-Ray occurrence. No markup is sent on selection.
  let selection: string | undefined
  function forgetSelection() {
    if (selection) window.axoCaptures?.delete(selection)
    selection = undefined
  }
  const events = new AbortController()
  const { signal } = events
  const host = document.createElement('div')
  const shell = host.attachShadow({ mode: 'closed' })
  const before = document.activeElement
  let refreshTimer = 0
  let frame = 0
  let resize: ResizeObserver | undefined
  function stop(reason?: string) {
    if (signal.aborted) return
    forgetSelection()
    events.abort()
    changes?.disconnect()
    clearTimeout(refreshTimer)
    resize?.disconnect()
    cancelAnimationFrame(frame)
    const restoreFocus = document.activeElement === host
    host.remove()
    if (restoreFocus && before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true })
    try {
      if (reason) port.postMessage({ status: reason })
      port.disconnect()
    } catch { /* panel closed */ }
  }
  let changes: MutationObserver | undefined
  port.onDisconnect.addListener(() => { void chrome.runtime.lastError; stop() })
  const leave = () => stop()
  window.addEventListener('pagehide', leave, { signal })
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop() }, { signal })
  const navigation = (window as Window & { navigation?: EventTarget }).navigation
  navigation?.addEventListener('currententrychange', leave, { signal })
  try {
    const bindings = new WeakMap<object, Element>()
    const data = await collectMetadata(url, bindings)
    if (!data || signal.aborted || document.hidden || location.href !== url) return stop()
    let partial = data.truncated
    let layers = layersOf(data, bindings)
    let layer: Layer = initial && Object.hasOwn(colors,initial) ? initial : 'Assets'
    let hover: Entry | undefined
    let locked: Entry | undefined
    host.popover = 'manual'
    host.setAttribute('aria-label', 'AXO X-Ray')
    host.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;margin:0!important;padding:0!important;border:0!important;background:transparent!important;overflow:hidden!important;pointer-events:auto!important;color-scheme:light!important'
    // A separate input document keeps native events out of the page's capture phase.
    const surface = document.createElement('iframe')
    surface.title = 'AXO X-Ray'
    surface.sandbox.add('allow-same-origin')
    surface.style.cssText = 'display:block;width:100%;height:100%;border:0;background:transparent'
    shell.append(surface)
    const modal = document.querySelector(':modal')
    const container = modal ?? document.documentElement
    container.append(host)
    host.showPopover()
    const ui = surface.contentDocument!
    ui.documentElement.style.overflow = 'hidden'
    const root = ui.body.attachShadow({ mode: 'closed' })
    root.innerHTML = `<style>
      :host{font:13px system-ui} *{box-sizing:border-box}
      .bar{position:absolute;z-index:1;top:10px;left:10px;max-width:calc(100% - 20px);display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:6px 9px;border:1px solid #222;border-radius:6px;background:white;color:#111;font:13px system-ui}
      button,select{background:white;color:#111;border:1px solid #aaa;border-radius:4px;padding:4px;font:inherit}
      .box{position:absolute;border:2px solid var(--layer);pointer-events:none}
      .box.active{outline:2px solid #111;background:color-mix(in srgb,var(--layer) 12%,transparent)}
      .tip{position:absolute;z-index:1;max-width:min(480px,calc(100% - 20px));max-height:6.5em;overflow:hidden;padding:4px 7px;border:1px solid #222;border-radius:6px;background:white;color:#111;font:12px/1.35 system-ui;overflow-wrap:anywhere;pointer-events:none}
      .box span{display:block;width:max-content;max-width:min(220px,70vw);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:var(--layer);color:white;padding:1px 4px;font:12px system-ui}
    </style><div class="bar" role="toolbar" aria-label="AXO X-Ray"><b>X-Ray</b><select aria-label="Vrstva"></select>
      <button title="Předchozí výskyt" aria-label="Předchozí výskyt">←</button><button title="Další výskyt" aria-label="Další výskyt">→</button>
      <button>Vybrat</button><button>Vypnout</button><small role="status"></small></div><div class="outlines"></div><div class="tip" hidden></div>`
    const bar = root.querySelector<HTMLElement>('.bar')!
    const outlines = root.querySelector<HTMLElement>('.outlines')!
    const status = root.querySelector('small')!
    const select = root.querySelector('select')!
    const tip = root.querySelector<HTMLElement>('.tip')!
    const buttons = [...root.querySelectorAll('button')]
    const boxes = new Map<Entry, HTMLElement>()
    const targets = new Map<Element, Entry>()
    for (const name of Object.keys(colors)) select.add(new Option(name, name))
    select.value = layer
    function render() {
      frame = 0
      if (location.href !== url || document.hidden || !host.isConnected) return stop()
      const measured = layers[layer].map(entry => {
        const rect = entry.element.getBoundingClientRect()
        const hidden = !entry.element.isConnected || !rect.width || !rect.height || rect.bottom < 0 ||
          rect.top > innerHeight || rect.right < 0 || rect.left > innerWidth ||
          !entry.element.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true })
        return { entry, rect, hidden }
      })
      for (const { entry, rect, hidden } of measured) {
        const box = boxes.get(entry)!
        box.hidden = hidden
        if (!box.hidden) {
          box.style.cssText = `left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px`
          box.classList.toggle('active', entry === (locked ?? hover))
        }
      }
      // #36: the target URL of the hovered or selected link, on the page itself.
      const shown = layer === 'Links' ? measured.find(m => m.entry === (locked ?? hover) && !m.hidden) : undefined
      tip.hidden = !shown
      if (shown) {
        tip.textContent = shown.entry.value
        const below = shown.rect.bottom + 6
        const top = below + tip.offsetHeight < innerHeight ? below : Math.max(0, shown.rect.top - 6 - tip.offsetHeight)
        const left = Math.max(10, Math.min(shown.rect.left, innerWidth - tip.offsetWidth - 10))
        tip.style.top = top + 'px'
        tip.style.left = left + 'px'
      }
    }
    function schedule() { if (!frame) frame = requestAnimationFrame(render) }
    function drawLayer() {
      boxes.clear()
      targets.clear()
      outlines.replaceChildren()
      resize?.disconnect()
      outlines.style.setProperty('--layer', colors[layer])
      for (const entry of layers[layer]) {
        const box = document.createElement('div')
        box.className = 'box'
        const label = document.createElement('span')
        label.textContent = entry.label
        box.append(label)
        outlines.append(box)
        boxes.set(entry, box)
        if (!targets.has(entry.element)) targets.set(entry.element, entry)
        resize?.observe(entry.element)
      }
      status.textContent = !boxes.size ? 'Výskyty nejsou dostupné' : 'Výskyty · ' + boxes.size
      if (partial) status.textContent += ' · částečná data'
      publish()
      schedule()
    }
    function beneath(x: number, y: number) {
      return document.elementsFromPoint(x, y).find(el => el !== host)
    }
    function hit(x: number, y: number) {
      // The transparent overlay owns the click. Hit-test the actual painted page beneath it.
      const target = beneath(x, y)
      for (let el = target; el; el = el.parentElement ?? undefined) {
        const entry = targets.get(el)
        if (entry) return entry
      }
    }
    function lock(entry?: Entry) {
      if (!entry || !entry.element.isConnected) return
      locked = entry
      publish()
      schedule()
    }
    function publish() {
      forgetSelection()
      let target: LiveTarget | undefined
      if (locked && (layer === 'Headings' || layer === 'Links')) {
        const element = locked.element
        const href = element.getAttribute('href')
        const locator = crypto.randomUUID()
        const ref = new WeakRef(element)
        const captures = window.axoCaptures ??= new Map()
        if (layer === 'Headings') {
          target = { locator, index: 0, level: Number(element.tagName[1]), text: locked.value }
          captures.set(locator, [{ ref }])
        } else if (href && href.length <= 4096 && address(href)) {
          const anchor = privateText(element) ? '' : (element.textContent ?? '').trim().slice(0, 256)
          target = { kind: 'link', locator, index: 0, url: address(href), anchor }
          captures.set(locator, [{ ref, href, base: document.baseURI }])
        }
        selection = target?.locator
      }
      const detail = locked && { layer, label: locked.label, value: locked.value, fields: locked.fields, target }
      port.postMessage({ detail, layer, partial })
    }
    function step(direction: number) {
      const entries = layers[layer].filter(e => e.element.isConnected && e.element.getClientRects().length)
      if (!entries.length) return
      const index = entries.indexOf((locked ?? hover)!)
      hover = entries[(index < 0 ? 0 : (index + direction + entries.length) % entries.length)]
      locked = undefined
      hover.element.scrollIntoView({block:'nearest',inline:'nearest'})
      lock(hover)
    }
    select.onchange = () => {
      layer = select.value as Layer
      hover = locked = undefined
      drawLayer()
    }
    buttons[0].onclick = () => step(-1)
    buttons[1].onclick = () => step(1)
    buttons[2].onclick = () => lock(locked ?? hover ?? layers[layer].find(e => !boxes.get(e)?.hidden))
    buttons[3].onclick = leave
    bar.addEventListener('pointermove', e => e.stopPropagation())
    ui.addEventListener('pointermove', e => {
      if (locked || bar.contains(e.target as Node)) return
      const mouse = e as PointerEvent
      const entry = hit(mouse.clientX, mouse.clientY)
      if (entry !== hover) { hover = entry; schedule() }
    })
    ui.addEventListener('click', e => {
      if (e.composedPath().includes(bar)) return
      e.preventDefault()
      e.stopPropagation()
      lock(hit(e.clientX, e.clientY))
    })
    // Toolbar actions must not also select the page underneath.
    bar.addEventListener('click', e => e.stopPropagation())
    ui.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); return }
      if (e.key === 'Tab') {
        const controls = [select, ...buttons]
        const i = controls.indexOf(root.activeElement as HTMLButtonElement)
        e.preventDefault()
        const next = i < 0 ? (e.shiftKey ? controls.length - 1 : 0) : (i + (e.shiftKey ? -1 : 1) + controls.length) % controls.length
        controls[next].focus()
      }
    }, {capture:true, signal})
    ui.addEventListener('keyup', e => { if (e.key === 'Escape') stop() }, { signal })
    ui.addEventListener('wheel', e => {
      if (e.ctrlKey) return
      e.preventDefault()
      const scale = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1
      let dx = e.deltaX * scale, dy = e.deltaY * scale
      for (let el = beneath(e.clientX, e.clientY); el; el = el.parentElement ?? undefined) {
        const style = getComputedStyle(el)
        const page = el === document.scrollingElement
        const x = page || /^(auto|scroll|overlay)$/.test(style.overflowX)
        const y = page || /^(auto|scroll|overlay)$/.test(style.overflowY)
        const left = el.scrollLeft, top = el.scrollTop
        el.scrollBy({ left: x ? dx : 0, top: y ? dy : 0, behavior: 'instant' })
        dx -= el.scrollLeft - left
        dy -= el.scrollTop - top
        if (x && style.overscrollBehaviorX !== 'auto') dx = 0
        if (y && style.overscrollBehaviorY !== 'auto') dy = 0
        if ((!dx && !dy) || page) break
      }
    }, { passive: false, signal })
    async function refresh() {
      refreshTimer = 0
      if (signal.aborted || !host.isConnected) return stop()
      const updated = await collectMetadata(url, bindings)
      if (!updated || signal.aborted) return stop()
      const next = layersOf(updated, bindings)
      // Preserve only the very same node and identity. A replacement with identical
      // markup must require a new selection, even at the same ordinal.
      const previous = locked
      locked = previous && next[layer].find(e => e.element === previous.element &&
        e.label === previous.label && (e.value === previous.value ||
          (layer === 'Images' && previous.element instanceof HTMLImageElement && !previous.value)))
      hover = undefined
      layers = next
      partial = updated.truncated
      drawLayer()
    }
    function queueRefresh() {
      schedule()
      if (!refreshTimer) refreshTimer = window.setTimeout(() => { void refresh().catch(() => stop()) }, 80)
    }
    changes = new MutationObserver(records => {
      // Text-only changes outside collected headings and links affect layout only.
      const evidenceChanged = records.some(r => r.type === 'attributes' ||
        [...r.addedNodes, ...r.removedNodes].some(n => n.nodeType === Node.ELEMENT_NODE) ||
        (r.target instanceof Element ? r.target : r.target.parentElement)?.closest('a,h1,h2,h3,h4,h5,h6'))
      if (evidenceChanged) queueRefresh()
      else schedule()
    })
    changes.observe(document, { attributes: true, childList: true, characterData: true, subtree: true })
    document.addEventListener('load', e => { if (e.target instanceof HTMLImageElement) queueRefresh() }, {capture:true, signal})
    document.addEventListener('focusin', e => {
      if (e.target !== host && host.isConnected) select.focus({preventScroll:true})
    }, {capture:true, signal})
    select.focus({preventScroll:true})
    resize = new ResizeObserver(schedule)
    window.addEventListener('scroll', schedule, {capture:true, passive:true, signal})
    window.addEventListener('resize', queueRefresh, {signal})
    drawLayer()
  } catch { stop('X-Ray se na této stránce nepodařilo spustit.') }
}

/**
 * #56/#53: a read also remembers, in this document's isolated world only, which live elements its headings
 * and links came from. Its `headingLocator` and `linkLocator` name those lists; nothing about the elements
 * leaves the page. Bind during collection, before a mutation can replace a node by an identical one.
 */
async function read(url: string) {
  const bindings = new WeakMap<object, Captured>()
  const data = await collectMetadata(url, undefined, (row, element) => {
    if (element.matches('a, area')) {
      const href = element.getAttribute('href')
      if (href && href.length <= 4096) bindings.set(row, { ref: new WeakRef(element), href, base: document.baseURI })
    } else if (/^h[1-6]$/.test(element.localName)) bindings.set(row, { ref: new WeakRef(element) })
  })
  if (!data) return data
  const captures = window.axoCaptures ??= new Map()
  function remember(rows: object[]) {
    const id = crypto.randomUUID()
    const elements = rows.map(row => bindings.get(row))
    captures.set(id, elements)
    for (const old of [...captures.keys()].slice(0, -16)) captures.delete(old)
    return id
  }
  return { ...data, headingLocator: remember(data.headings), linkLocator: remember(data.linkDetails) }
}

/** The Collector's link key: http(s), no credentials, query or fragment. */
function address(href: string | null) {
  if (!href?.trim()) return ''
  try {
    const url = new URL(href, document.baseURI)
    if (!['http:', 'https:'].includes(url.protocol)) return ''
    url.username = url.password = url.search = url.hash = ''
    return url.href.length <= 2048 ? url.href : ''
  } catch { return '' }
}

/**
 * The very element a read of this document collected, if it is still itself: connected, with the same
 * level and text (heading) or address and anchor text (link). A moved element is still itself; a replaced
 * element, a reload, another document or a changed identity refuse, so a random element is never used.
 */
function resolve(url: string, target: LiveTarget): Element | Exclude<LocateResult, 'found' | 'hidden'> {
  if (location.href !== url) return 'unavailable'
  const capture = window.axoCaptures?.get(target.locator)?.[target.index]
  const element = capture?.ref.deref()
  if (!element) return 'changed'
  if (!element.isConnected || element.ownerDocument !== document) return 'missing'
  if (target.kind === 'link') {
    if (capture?.href !== element.getAttribute('href') || capture.base !== document.baseURI) return 'changed'
    const anchor = privateText(element) ? '' : (element.textContent ?? '').trim().slice(0, 256)
    return element.matches('a, area') && address(element.getAttribute('href')) === target.url && anchor === target.anchor ? element : 'changed'
  }
  const text = privateText(element) ? '' : headingName(element, (element as HTMLElement).innerText ?? '').trim().slice(0, 2048)
  return Number(element.tagName[1]) === target.level && text === target.text ? element : 'changed'
}

const shown = (element: Element) => Boolean(element.getClientRects().length) && element.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true })

/** #56/#53: outline the resolved element. The page is not modified apart from a temporary overlay outside its content. */
function locate(url: string, target: LiveTarget, reveal: boolean): LocateResult {
  const element = resolve(url, target)
  if (typeof element === 'string') return element
  if (!shown(element)) return 'hidden'
  if (reveal) outline(element)
  return 'found'
}

/** #63: the masked HTML excerpt of the resolved element, also when it is hidden. Nothing else is read. */
function evidence(url: string, target: LiveTarget): { result: LocateResult; html?: string } {
  const element = resolve(url, target)
  if (typeof element === 'string') return { result: element }
  return { result: shown(element) ? 'found' : 'hidden', html: htmlEvidence(element).html }
}
function outline(element: Element) {
  window.axoLocated?.()
  // One expiring identity for the selected X-Ray occurrence. No markup is sent on selection.
  let selection: string | undefined
  function forgetSelection() {
    if (selection) window.axoCaptures?.delete(selection)
    selection = undefined
  }
  const events = new AbortController()
  const host = document.createElement('div')
  const shell = host.attachShadow({ mode: 'closed' })
  let frame = 0
  let timer = 0
  function clear() {
    if (events.signal.aborted) return
    forgetSelection()
    events.abort()
    cancelAnimationFrame(frame)
    clearTimeout(timer)
    host.remove()
    if (window.axoLocated === clear) window.axoLocated = undefined
  }
  window.axoLocated = clear
  host.popover = 'manual'
  host.setAttribute('aria-hidden', 'true')
  host.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;margin:0!important;padding:0!important;border:0!important;background:transparent!important;overflow:hidden!important;pointer-events:none!important'
  shell.innerHTML = `<style>div{position:fixed;box-sizing:border-box;border:3px solid ${colors.Headings};outline:2px solid white;box-shadow:0 0 0 100vmax rgb(0 0 0 / .2);pointer-events:none}</style><div></div>`
  const box = shell.querySelector('div')!
  function place() {
    if (!element.isConnected) return clear()
    const r = element.getBoundingClientRect()
    box.style.cssText = `left:${r.left - 4}px;top:${r.top - 4}px;width:${r.width + 8}px;height:${r.height + 8}px`
    frame = requestAnimationFrame(place)
  }
  // The outline lasts a few seconds once the tab is shown, so a switch to the tab never misses it.
  function start() {
    if (document.hidden || timer) return
    timer = window.setTimeout(clear, 4000)
  }
  ;(document.querySelector(':modal') ?? document.documentElement).append(host)
  host.showPopover()
  element.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
  place()
  start()
  document.addEventListener('visibilitychange', start, { signal: events.signal })
  window.addEventListener('pagehide', clear, { signal: events.signal })
  ;(window as Window & { navigation?: EventTarget }).navigation?.addEventListener('currententrychange', clear, { signal: events.signal })
}

window.axoContent = { pdfTargets, read, prepare, locate, evidence }

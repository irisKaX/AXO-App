import { answerSelector, exposed, linkCounts, nestedAnswer, toggleDisclosure } from './disclosures'
import { pdfTargets } from '../../tools/pdf/documents'
import { overlay } from './overlay'
import { collectMetadata } from '../../../extension/collect'
import { headingName, privateText } from '../../core/collector/diagnostics'
import { colors, identity, layersOf, names, type Entry, type Mode } from './layers'
import type { LiveTarget, LocateResult } from './locate'
import { htmlEvidence } from '../../core/collector/htmlEvidence'

type Captured = { ref: WeakRef<Element>; href?: string; base?: string }

declare global {
  interface Window {
    axoContent: { pdfTargets: typeof pdfTargets; read: typeof read; prepare: typeof prepare; locate: typeof locate; evidence: typeof evidence }
    axoPending?: { token: string; ref: WeakRef<Element>; identity: string; kind: 'link'|'image'|'heading'|'control'; expires: number }
    axoLocated?: () => void
    axoCaptures?: Map<string, (Captured | undefined)[]>
  }
}

// The background worker connects to this exact document once. Ordinary Collector reads install no listeners.
async function prepare(url: string, nonce: string, layer?: Mode) {
  // tabs.update(active:true) can resolve before the renderer becomes visible.
  if (document.hidden) await new Promise<void>(resolve => {
    const finish = () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', finish)
      resolve()
    }
    const timer = setTimeout(finish, 1500)
    document.addEventListener('visibilitychange', finish)
  })
  if (location.href !== url || document.hidden) return false
  function accept(port: chrome.runtime.Port) {
    if (port.name !== nonce || port.sender?.id !== chrome.runtime.id ||
        port.sender.tab || (port.sender.url && port.sender.url !== chrome.runtime.getURL('background.js'))) return
    clearTimeout(timer)
    chrome.runtime.onConnect.removeListener(accept)
    void inspect(port, url, layer)
  }
  const timer = setTimeout(() => chrome.runtime.onConnect.removeListener(accept), 3000)
  chrome.runtime.onConnect.addListener(accept)
  return true
}

async function inspect(port: chrome.runtime.Port, url: string, initial?: Mode) {
  // One expiring identity for the selected X-Ray occurrence. No markup is sent on selection.
  let selection: string | undefined
  function forgetSelection() {
    if (selection) window.axoCaptures?.delete(selection)
    selection = undefined
  }
  const events = new AbortController()
  const { signal } = events
  const heartbeat = setInterval(() => port.postMessage({keepAlive:true}), 15000)
  signal.addEventListener('abort', () => clearInterval(heartbeat))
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
  const navigation = (window as Window & { navigation?: EventTarget }).navigation
  try {
    // O₂ writes the question ID into history when expanding a nested answer.
    // Allow one matching push/replace, including a delayed write after animation.
    let opening: { question: HTMLElement; id: string; until: number } | undefined
    function expectFragment(question: HTMLElement) {
      const id = question.id
      if (/^[A-Za-z0-9_-]{1,128}$/.test(id) && document.getElementById(id) === question)
        opening = { question, id, until: performance.now() + 1500 }
    }
    navigation?.addEventListener('currententrychange', event => {
      const type = (event as Event & { navigationType?: string }).navigationType
      // State-only writes (analytics, scroll restoration) keep this exact document and address.
      // Do not consume a pending FAQ fragment when its handler first saves the current state.
      if (event.isTrusted && (type === 'push' || type === 'replace') && location.href === url) return
      const pending = opening
      opening = undefined
      if (!pending || !event.isTrusted || (type !== 'push' && type !== 'replace') ||
          document.hidden || performance.now() > pending.until ||
          document.getElementById(pending.id) !== pending.question ||
          location.href !== url.split('#')[0] + '#' + pending.id) return stop()
      url = location.href
      port.postMessage({faqFragment:pending.id})
      // A delayed history write changes document.baseURI after the DOM refresh.
      // Rebuild link identities even when there is no further DOM mutation.
      queueRefresh()
    }, { signal })
    const bindings = new WeakMap<object, Element>()
    const data = await collectMetadata(url, bindings)
    if (!data || signal.aborted || document.hidden || location.href !== url) return stop()
    let partial = data.truncated
    let layers = layersOf(data, bindings)
    let layer: Mode = initial && Object.hasOwn(names,initial) ? initial : 'Universal'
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
    function valid(entry: Entry) {
      return !signal.aborted && !document.hidden && location.href === url && entry.element.isConnected &&
        entry.element.ownerDocument === document && identity(entry.element) === entry.identity
    }
    function detail(entry: Entry) {
      if (!entry.section || entry !== locked || !valid(entry)) return
      const token = crypto.randomUUID()
      const kind = entry.control ? 'control' : entry.section === 'Headings' ? 'heading' : entry.section === 'Images' ? 'image' : 'link'
      window.axoPending = {token, ref:new WeakRef(entry.element), identity:entry.identity, kind, expires:Date.now()+20000}
      setTimeout(() => { if (window.axoPending?.token === token) delete window.axoPending }, 20000)
      port.postMessage({open:{token, section:entry.section}})
    }
    const view = overlay(root, { schedule, step, stop:leave, detail, valid,
      choose(next) { layer = next; hover = locked = undefined; drawLayer() },
      unpin() { locked = hover = undefined; publish(); schedule() },
    })
    const { outlines, mode } = view
    const boxes = new Map<Entry, HTMLElement>()
    const targets = new Map<Element, Entry>()
    let showCounts: (() => void) | undefined
    const single = ui.createElement('div')
    single.className = 'box active'
    let ready = false
    function render() {
      frame = 0
      if (location.href !== url || !host.isConnected) return stop()
      if (document.hidden) return
      const selected = locked ?? hover
      const universal = layer === 'Universal'
      const entries = universal ? (selected ? [selected] : []) : layers[layer]
      const measured = entries.map(entry => {
        const rect = exposed(entry.element, false, entry.layer === 'Links')
        const hidden = !rect || rect.bottom < 0 || rect.top > innerHeight || rect.right < 0 || rect.left > innerWidth
        // A short inline link (e.g. Moje O₂) must stay readable. Put its
        // label in the FAQ margin when available, otherwise keep the outline.
        const answer = layer === 'Links' && !hidden ? entry.element.closest(nestedAnswer) : null
        return { entry, rect, hidden, margin: answer?.getBoundingClientRect().left }
      })
      showCounts?.()
      single.hidden = !selected
      for (const { entry, rect, hidden, margin } of measured) {
        const box = universal ? single : boxes.get(entry)!
        box.hidden = hidden
        if (rect && !hidden) {
          box.style.cssText = `left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px`
          box.classList.toggle('active', entry === selected)
          if (!universal) {
            const label = box.firstElementChild as HTMLElement
            label.hidden = margin !== undefined && margin < 72
            // A badge must not obscure the first letters of a heading or CTA.
            // Keep the dedicated FAQ gutter. Prefer the side margin elsewhere.
            const left = Math.max(0, Math.min(rect.left, innerWidth - 224)) - rect.left
            const side = layer === 'Headings' ? 42 : layer === 'Links' ? 82 : 230
            label.style.cssText = margin !== undefined
              ? `right:${rect.right - margin + 6}px;top:-2px`
              : rect.left >= side ? 'right:calc(100% + 7px);top:-2px'
              : `left:${left}px;` + (rect.top >= 28 ? 'bottom:calc(100% + 6px)' : 'top:calc(100% + 6px)')
          }
        }
      }
      const active = measured.find(m => m.entry === selected && !m.hidden)
      view.update(layer, selected ? layers[layer].indexOf(selected) : -1, layers[layer].length, !!partial)
      view.render(active?.entry, active?.rect, !!locked)
      if (!ready) {
        const rect = mode.getBoundingClientRect()
        if (!host.matches(':popover-open') || !surface.checkVisibility() || !rect.width || !rect.height ||
            rect.right <= 0 || rect.bottom <= 0 || rect.left >= surface.clientWidth || rect.top >= surface.clientHeight)
          return stop('Lišta X-Ray není viditelná.')
        ready = true
        publish()
      }
    }
    function schedule() { if (!frame) frame = requestAnimationFrame(render) }
    function drawLayer() {
      boxes.clear()
      targets.clear()
      outlines.replaceChildren()
      resize?.disconnect()
      const universal = layer === 'Universal'
      outlines.style.setProperty('--layer', layer === 'Universal' ? '#171717' : colors[layer])
      if (universal) outlines.append(single)
      for (const entry of layers[layer]) {
        if (!targets.has(entry.element)) targets.set(entry.element, entry)
        resize?.observe(entry.element)
        const answer = entry.element.closest(answerSelector + ', [role=region]')
        if (answer) resize?.observe(answer)
        if (universal) continue
        const box = ui.createElement('div')
        box.className = 'box'
        const label = document.createElement('span')
        label.textContent = entry.label
        box.append(label)
        outlines.append(box)
        boxes.set(entry, box)
      }
      showCounts = layer === 'Links' ? linkCounts(targets.keys(), outlines, resize) : undefined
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
        if (entry && exposed(el)) return entry
      }
    }
    function lock(entry?: Entry) {
      if (!entry || !valid(entry)) return
      locked = entry
      publish()
      schedule()
    }
    function publish() {
      if (!ready || signal.aborted) return
      forgetSelection()
      let target: LiveTarget | undefined
      if (locked && !locked.control && (locked.layer === 'Headings' || locked.layer === 'Links')) {
        const element = locked.element
        const href = element.getAttribute('href')
        const locator = crypto.randomUUID()
        const ref = new WeakRef(element)
        const captures = window.axoCaptures ??= new Map()
        if (locked.layer === 'Headings') {
          target = { locator, index: 0, level: Number(element.tagName[1]), text: locked.value }
          captures.set(locator, [{ ref }])
        } else if (href && href.length <= 4096 && address(href)) {
          const anchor = privateText(element) ? '' : (element.textContent ?? '').trim().slice(0, 256)
          target = { kind: 'link', locator, index: 0, url: address(href), anchor }
          captures.set(locator, [{ ref, href, base: document.baseURI }])
        }
        selection = target?.locator
      }
      const detail = locked && { layer:locked.layer, label: locked.label, value: locked.value, fields: locked.fields, target }
      port.postMessage({ detail, layer, partial })
    }
    function step(direction: number) {
      const entries = layers[layer].filter(e => e.layer === 'Links' ? exposed(e.element, true) : shown(e.element))
      if (!entries.length) return
      const index = entries.indexOf((locked ?? hover)!)
      hover = entries[(index < 0 ? (direction > 0 ? 0 : entries.length - 1) : (index + direction + entries.length) % entries.length)]
      locked = undefined
      hover.element.scrollIntoView({block:'nearest',inline:'nearest'})
      lock(hover)
    }
    ui.addEventListener('pointermove', e => {
      if (locked) return
      const entry = hit(e.clientX, e.clientY)
      if (entry !== hover) { hover = entry; schedule() }
    })
    ui.addEventListener('click', e => {
      e.preventDefault()
      e.stopPropagation()
      opening = undefined
      if (location.href !== url) return stop()
      if (view.dismiss()) return
      if (e.isTrusted && !document.hidden && (layer === 'Links' || layer === 'Universal') &&
          toggleDisclosure(beneath(e.clientX, e.clientY), expectFragment)) {
        if (signal.aborted) return
        locked = hover = undefined
        publish()
        queueRefresh()
        return
      }
      lock(hit(e.clientX, e.clientY))
    })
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
      if (document.hidden) return
      const updated = await collectMetadata(url, bindings)
      if (!updated || signal.aborted) return stop()
      const next = layersOf(updated, bindings)
      // Preserve only the very same node and identity. A replacement with identical
      // markup must require a new selection, even at the same ordinal.
      const previous = locked
      locked = previous && next[layer].find(e => e.element === previous.element &&
        e.layer === previous.layer && e.label === previous.label &&
        ((e.value === previous.value && e.identity === previous.identity) ||
          (e.layer === 'Images' && previous.element instanceof HTMLImageElement && !previous.value && e.value)))
      if (locked && !exposed(locked.element, true)) locked = undefined
      // Preserve keyboard focus and the expanded value through unrelated page updates.
      if (previous && locked && previous.identity === locked.identity &&
          JSON.stringify(previous.facts) === JSON.stringify(locked.facts) &&
          JSON.stringify(previous.fields) === JSON.stringify(locked.fields)) {
        next[layer][next[layer].indexOf(locked)] = previous
        locked = previous
      }
      hover = undefined
      layers = next
      partial = updated.truncated
      drawLayer()
    }
    function queueRefresh() {
      if (document.hidden) return
      schedule()
      if (!refreshTimer) refreshTimer = window.setTimeout(() => { void refresh().catch(() => stop()) }, 80)
    }
    document.addEventListener('visibilitychange', () => {
      hover = undefined
      if (document.hidden) {
        opening = undefined
        clearTimeout(refreshTimer)
        refreshTimer = 0
        cancelAnimationFrame(frame)
        frame = 0
      } else {
        if (locked && !valid(locked)) { locked = undefined; publish() }
        queueRefresh()
      }
    }, {signal})
    changes = new MutationObserver(records => {
      // Text-only changes outside collected headings and links affect layout only.
      const evidenceChanged = records.some(r => r.type === 'attributes' ||
        [...r.addedNodes, ...r.removedNodes].some(n => n.nodeType === Node.ELEMENT_NODE) ||
        (r.target instanceof Element ? r.target : r.target.parentElement)?.closest('a,h1,h2,h3,h4,h5,h6,button,[role=button]'))
      if (evidenceChanged) queueRefresh()
      else schedule()
    })
    changes.observe(document, { attributes: true, childList: true, characterData: true, subtree: true })
    document.addEventListener('transitionend', schedule, {capture:true, signal})
    document.addEventListener('load', e => { if (e.target instanceof HTMLImageElement) queueRefresh() }, {capture:true, signal})
    document.addEventListener('focusin', e => {
      if (e.target !== host && host.isConnected) mode.focus({preventScroll:true})
    }, {capture:true, signal})
    mode.focus({preventScroll:true})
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
async function read(url: string, token?: string | null) {
  const pending = token && window.axoPending?.token === token ? window.axoPending : undefined
  const matches = new Set<object>()
  const bindings = new WeakMap<object, Captured>()
  const data = await collectMetadata(url, undefined, (row, element) => {
    if (pending && pending.ref.deref() === element && identity(element) === pending.identity) matches.add(row)
    if (element.matches('a, area')) {
      const href = element.getAttribute('href')
      if (href && href.length <= 4096) bindings.set(row, { ref: new WeakRef(element), href, base: document.baseURI })
    } else if (/^h[1-6]$/.test(element.localName)) bindings.set(row, { ref: new WeakRef(element) })
  })
  if (!data) return data
  const captures = window.axoCaptures ??= new Map()
  function remember(rows: object[]) {
    const elements = rows.map(row => bindings.get(row))
    // Several AXO views can read this document. Reuse an identical node list instead
    // of evicting an active read just because the panel read the same page again.
    // The target's own text, level, href and visibility are still checked by resolve().
    for (const [id, previous] of captures) {
      if (previous.length === elements.length && elements.every((item, i) => {
        const old = previous[i]
        if (!item || !old) return item === old
        const node = item.ref.deref()
        return !!node && node === old.ref.deref() && item.href === old.href && item.base === old.base
      })) {
        captures.delete(id)
        captures.set(id, previous)
        return id
      }
    }
    const id = crypto.randomUUID()
    captures.set(id, elements)
    for (const old of [...captures.keys()].slice(0, -16)) captures.delete(old)
    return id
  }
  // Never recover by address or ordinal. A new node with identical markup is not the selected one.
  let xray: { token: string; item: string } | undefined
  if (pending && pending.expires > Date.now() && window.axoPending === pending) {
    const element = pending.ref.deref()
    const rows = { heading:data.headings, link:data.linkDetails, image:data.images, control:data.controls }[pending.kind]
    if (element?.isConnected && shown(element) && identity(element) === pending.identity && rows?.filter(row => matches.has(row) && !row.global).length === 1) {
      xray = {token:pending.token, item:pending.kind + ':' + rows.findIndex(row => matches.has(row))}
    }
    delete window.axoPending
  }
  return { ...data, xray, headingLocator: remember(data.headings), linkLocator: remember(data.linkDetails) }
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

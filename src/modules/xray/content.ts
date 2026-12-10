import { panelTabId } from '../../../extension/tabPanel.js'
import { collectMetadata } from '../../../extension/collect'
import { colors, layersOf, type Entry, type Layer } from './layers'

declare global {
  interface Window { axoContent: { read: typeof collectMetadata; prepare: typeof prepare } }
}

// A panel connects to this exact document once. Ordinary Collector reads install no listeners.
function prepare(url: string, nonce: string) {
  if (location.href !== url || document.hidden) return false
  function accept(port: chrome.runtime.Port) {
    if (port.name !== nonce || port.sender?.id !== chrome.runtime.id ||
        panelTabId(port.sender.url) === undefined || port.sender.tab) return
    clearTimeout(timer)
    chrome.runtime.onConnect.removeListener(accept)
    void inspect(port, url)
  }
  const timer = setTimeout(() => chrome.runtime.onConnect.removeListener(accept), 3000)
  chrome.runtime.onConnect.addListener(accept)
  return true
}

async function inspect(port: chrome.runtime.Port, url: string) {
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
    let layer: Layer = 'Assets'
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
      .box span{display:block;width:max-content;max-width:min(220px,70vw);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:var(--layer);color:white;padding:1px 4px;font:12px system-ui}
    </style><div class="bar" role="toolbar" aria-label="AXO X-Ray"><b>X-Ray</b><select aria-label="Vrstva"></select>
      <button title="Předchozí výskyt" aria-label="Předchozí výskyt">←</button><button title="Další výskyt" aria-label="Další výskyt">→</button>
      <button>Vybrat</button><button>Vypnout</button><small role="status"></small></div><div class="outlines"></div>`
    const bar = root.querySelector<HTMLElement>('.bar')!
    const outlines = root.querySelector<HTMLElement>('.outlines')!
    const status = root.querySelector('small')!
    const select = root.querySelector('select')!
    const buttons = [...root.querySelectorAll('button')]
    const boxes = new Map<Entry, HTMLElement>()
    const targets = new Map<Element, Entry>()
    for (const name of Object.keys(colors)) select.add(new Option(name, name))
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
      const detail = locked && { layer, label: locked.label, value: locked.value, fields: locked.fields }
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

window.axoContent = { read: collectMetadata, prepare }

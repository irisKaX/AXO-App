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
        port.sender.url !== chrome.runtime.getURL('app/panel.html') || port.sender.tab) return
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
  const root = host.attachShadow({ mode: 'closed' })
  const before = document.activeElement
  let frame = 0
  let resize: ResizeObserver | undefined
  function stop(reason?: string) {
    if (signal.aborted) return
    events.abort()
    changes.disconnect()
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
  // The snapshot includes inherited styles, relative order and ancestor component IDs.
  // Never transfer a selection to a replacement element or silently reuse changed evidence.
  const changes = new MutationObserver(records => {
    if (records.some(r => !(r.type === 'childList' && r.addedNodes.length === 1 && r.addedNodes[0] === host && !r.removedNodes.length)))
      stop('Stránka se změnila. Spusťte X-Ray znovu.')
  })
  changes.observe(document, { attributes: true, childList: true, characterData: true, subtree: true })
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
    const layers = layersOf(data, bindings)
    const sources = data.images.flatMap(row => {
      const element = bindings.get(row)
      if (!element) return []
      const read = row.kind === 'image' && element instanceof HTMLImageElement
        ? () => element.currentSrc : () => getComputedStyle(element).backgroundImage
      return [{ read, initial: read() }]
    })
    function sameImages() {
      if (sources.every(source => source.read() === source.initial)) return true
      stop('Zdroj obrázku se změnil. Spusťte X-Ray znovu.')
      return false
    }
    document.addEventListener('load', e => { if (e.target instanceof HTMLImageElement) sameImages() }, {capture:true, signal})
    let layer: Layer = 'Assets'
    let hover: Entry | undefined
    let locked: Entry | undefined
    host.popover = 'manual'
    host.setAttribute('aria-label', 'AXO X-Ray')
    host.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;margin:0!important;padding:0!important;border:0!important;background:transparent!important;overflow:hidden!important;pointer-events:auto!important;color-scheme:light!important'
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
    function changeLayer() {
      layer = select.value as Layer
      hover = locked = undefined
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
      if (data?.truncated) status.textContent += ' · částečná data'
      port.postMessage({ layer, partial: data?.truncated })
      schedule()
    }
    function hit(x: number, y: number) {
      // The transparent overlay owns the click. Hit-test the actual painted page beneath it.
      const target = document.elementsFromPoint(x, y).find(el => el !== host)
      for (let el = target; el; el = el.parentElement ?? undefined) {
        const entry = targets.get(el)
        if (entry) return entry
      }
    }
    function lock(entry?: Entry) {
      if (!entry || !entry.element.isConnected) return
      locked = entry
      const {element: _, ...detail} = entry
      port.postMessage({ detail, layer, partial: data?.truncated })
      schedule()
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
    select.onchange = changeLayer
    buttons[0].onclick = () => step(-1)
    buttons[1].onclick = () => step(1)
    buttons[2].onclick = () => lock(locked ?? hover ?? layers[layer].find(e => !boxes.get(e)?.hidden))
    buttons[3].onclick = leave
    bar.addEventListener('pointermove', e => e.stopPropagation())
    host.addEventListener('pointermove', e => {
      if (locked || bar.contains(e.target as Node)) return
      const mouse = e as PointerEvent
      const entry = hit(mouse.clientX, mouse.clientY)
      if (entry !== hover) { hover = entry; schedule() }
    })
    host.addEventListener('click', e => {
      if (e.composedPath().includes(bar)) return
      e.preventDefault()
      e.stopPropagation()
      lock(hit(e.clientX, e.clientY))
    })
    // Shadow retargeting hides toolbar internals from a host listener.
    bar.addEventListener('click', e => e.stopPropagation())
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); stop(); return }
      if (e.key === 'Tab') {
        const controls = [select, ...buttons]
        const i = controls.indexOf(root.activeElement as HTMLButtonElement)
        e.preventDefault()
        controls[(i + (e.shiftKey ? -1 : 1) + controls.length) % controls.length].focus()
      }
    }, {capture:true, signal})
    document.documentElement.append(host)
    host.showPopover()
    select.focus({preventScroll:true})
    resize = new ResizeObserver(schedule)
    window.addEventListener('scroll', schedule, {capture:true, passive:true, signal})
    window.addEventListener('resize', () => { if (sameImages()) schedule() }, {signal})
    changeLayer()
  } catch { stop('X-Ray se na této stránce nepodařilo spustit.') }
}

window.axoContent = { read: collectMetadata, prepare }

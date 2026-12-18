/** @typedef {{left: number, top: number, width: number, height: number}} Rect */

/**
 * Runs in the selected tab's isolated world. The expected address protects
 * against navigation between a tabs API check and script execution.
 * @param {string} expectedUrl
 * @param {{kind: 'inspect' | 'scroll' | 'restore' | 'select' | 'cancel' | 'prompt' | 'scan' | 'check', watch?: boolean, countdown?: boolean, includeSticky?: boolean, message?: string, selector?: string, mode?: string, x?: number, y?: number, hideFixed?: boolean, fallback?: {x:number,y:number}, restoreDocument?:boolean, settle?: number, stuck?: boolean}} command
 * #94 I11 (responsive renders): `settle` waits up to that many ms for a stable render of the viewport (position,
 * document size, visible images, fonts and short animations); `stuck` shows sticky elements that are actually stuck
 * at their own place in the flow instead, so they neither repeat over content nor disappear before they are captured.
 * The result's `settled` says whether that render settled in time; the worker never accepts a part that did not.
 * Each command is short (at most `settle` ms), so a stop in AXO takes effect between commands.
 */
export async function screenshotPage(expectedUrl, command) {
  const root = document.documentElement
  const state = /** @type {typeof globalThis & { axoWatch?: { target?: Element, cancelled:boolean, stop:()=>void }; axoPick?: () => void; axoRestore?: number; axoScroller?: HTMLElement; axoHidden?: Map<HTMLElement, [string, string]>; axoStuck?: Map<HTMLElement, string | null> }} */ (globalThis)
  /** @param {number} ms */
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  // Two frames, or a timeout where the tab does not paint.
  const frames = () => new Promise((resolve) => {
    const timer = setTimeout(resolve, 120)
    requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(timer); resolve(undefined) }))
  })
  /** @param {Element} element */
  function inView(element) {
    const r = element.getBoundingClientRect()
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth
  }
  /**
   * Waits until the viewport shows a finished render: the same position and document size on two samples, no visible
   * image still loading and no short animation or transition still running in view. Infinite or long animations are
   * not waited for. Returns whether the render settled within `budget` ms.
   * @param {number} budget
   */
  async function settle(budget) {
    const end = performance.now() + budget
    const left = () => Math.max(0, end - performance.now())
    await frames()
    if (document.fonts?.status === 'loading') await Promise.race([document.fonts.ready, wait(left())])
    let previous = ''
    while (left() > 0) {
      const images = Array.from(document.images).filter((image) => !image.complete && inView(image))
      const animations = (document.getAnimations?.() ?? []).filter((animation) => {
        if (animation.playState !== 'running') return false
        const target = /** @type {KeyframeEffect | null} */ (animation.effect)?.target
        const timing = animation.effect?.getComputedTiming()
        const remaining = Number(timing?.endTime) - Number(timing?.localTime ?? 0)
        return Number.isFinite(remaining) && remaining > 0 && remaining <= 4000 && (!target || inView(target))
      })
      const sample = [scrollX, scrollY, root.scrollWidth, root.scrollHeight, images.length, animations.length].join()
      if (!images.length && !animations.length && sample === previous) return true
      previous = sample
      const pending = [...images.map((image) => new Promise((resolve) => {
        image.addEventListener('load', resolve, { once: true })
        image.addEventListener('error', resolve, { once: true })
      })), ...animations.map((animation) => animation.finished.catch(() => undefined))]
      // A transition started by scrolling appears a frame later; sample again shortly even when nothing is pending.
      await Promise.race([pending.length ? Promise.all(pending) : wait(100), wait(Math.min(left(), pending.length ? 1000 : 100))])
      await frames()
    }
    return false
  }
  function showStuck() {
    for (const [element, style] of state.axoStuck ?? []) {
      if (style === null) element.removeAttribute('style')
      else element.setAttribute('style', style)
    }
    delete state.axoStuck
  }
  /**
   * A sticky element is stuck when it is away from its place in the flow. For the capture it is shown at that place
   * (position: relative, inset: auto takes the same space), so it neither covers content further down nor leaves its
   * own place empty. The page's own style attribute comes back with `showStuck`.
   */
  function hideStuck() {
    showStuck()
    state.axoStuck = new Map()
    for (const node of document.querySelectorAll('body *')) {
      if (!(node instanceof HTMLElement) || state.axoHidden?.has(node)) continue
      const { position, visibility } = getComputedStyle(node)
      if (position !== 'sticky' || visibility !== 'visible') continue
      const actual = node.getBoundingClientRect()
      const style = node.getAttribute('style')
      node.style.setProperty('position', 'relative', 'important')
      node.style.setProperty('inset', 'auto', 'important')
      const natural = node.getBoundingClientRect()
      if (Math.abs(actual.top - natural.top) > 0.5 || Math.abs(actual.left - natural.left) > 0.5) state.axoStuck.set(node, style)
      else if (style === null) node.removeAttribute('style')
      else node.setAttribute('style', style)
    }
  }

  // Removing AXO's own notice or selection layer needs no address check: a same-document URL change
  // must not leave it behind. Resolves once the page has painted without it.
  if (command.kind === 'cancel') {
    state.axoWatch?.stop()
    if (!state.axoPick) return null
    state.axoPick()
    await new Promise((resolve) => {
      setTimeout(resolve, 150)
      requestAnimationFrame(() => requestAnimationFrame(resolve))
    })
    return null
  }
  // Responsive cleanup is injected only into the original documentId. A same-document
  // navigation must not strand hidden elements. Never read a different URL for capture.
  if (location.href !== expectedUrl && !(command.kind === 'restore' && command.restoreDocument)) return null
  // Full-page screenshots only. In quirks mode the body measures the viewport.
  // Some pages put all scrolling on a viewport-sized shell. Never expand a
  // smaller panel, a dialog or content hidden behind an overlay.
  const viewport = command.mode === 'full' && document.compatMode === 'BackCompat' ? document.body : root
  function pageScroller() {
    if (viewport.scrollHeight > viewport.clientHeight || viewport.scrollWidth > viewport.clientWidth) return
    let node = document.elementFromPoint(innerWidth / 2, innerHeight / 2)
    if (node?.closest('dialog, [role="dialog"], [aria-modal="true"]')) return
    while (node && node !== root) {
      if (node instanceof HTMLElement && node !== document.scrollingElement && node.scrollHeight > node.clientHeight &&
          node.offsetWidth === viewport.clientWidth && node.clientHeight === viewport.clientHeight &&
          ['auto', 'scroll'].includes(getComputedStyle(node).overflowY)) {
        const rect = node.getBoundingClientRect()
        if (!rect.top && !rect.left && !node.clientTop && !node.clientLeft &&
            rect.width === node.offsetWidth && rect.height === node.clientHeight) return node
      }
      node = node.parentElement
    }
  }
  if (command.watch) {
    state.axoWatch?.stop()
    const timer = setTimeout(stop, 125000)
    function stop() {
      clearTimeout(timer)
      window.removeEventListener('keydown', escape, true)
      if (!state.axoRestore) delete state.axoScroller
      delete state.axoWatch
    }
    /** @param {KeyboardEvent} event */
    function escape(event) {
      if (event.key !== 'Escape' || !state.axoWatch) return
      event.preventDefault()
      event.stopImmediatePropagation()
      state.axoWatch.cancelled = true
      state.axoPick?.()
    }
    state.axoScroller = command.mode === 'full' ? pageScroller() : undefined
    state.axoWatch = { cancelled: false, stop, target: state.axoScroller }
    window.addEventListener('keydown', escape, true)
  }
  if (['select', 'scan', 'check'].includes(command.kind) && !state.axoWatch) return null
  if (state.axoWatch?.cancelled && command.kind !== 'restore') return null

  if (command.kind === 'scan') {
    // The animation is a cue for the current tile. Only the worker counts tiles.
    const host = document.createElement('div')
    host.dataset.axoScan = ''
    host.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;z-index:2147483647!important;pointer-events:none!important'
    const layer = host.attachShadow({ mode: 'open' })
    const beam = document.createElement('div')
    beam.style.cssText = 'position:absolute;inset:0 0 auto;height:3px;background:white;box-shadow:0 1px 5px black'
    const label = document.createElement('div')
    label.style.cssText = 'position:absolute;top:16px;left:50%;transform:translateX(-50%);background:#171717;color:white;padding:8px 14px;border-radius:6px;font:14px system-ui'
    label.setAttribute('role', 'status')
    layer.append(beam, label)
    root.append(host)
    const completed = await new Promise(resolve => {
      let seconds = command.countdown ? 3 : 0
      let timer = 0
      /** @param {boolean} ok */
      function end(ok) {
        clearTimeout(timer)
        host.remove()
        delete state.axoPick
        resolve(ok)
      }
      function tick() {
        label.textContent = 'AXO · ' + (seconds ? 'Za ' + seconds + ' s' : command.message) + ' · Esc zruší'
        if (seconds > 0) {
          seconds--
          timer = window.setTimeout(tick, 1000)
          return
        }
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
          beam.animate([{top:'0%'}, {top:'100%'}], {duration:350})
        }
        timer = window.setTimeout(() => end(true), 360)
      }
      state.axoPick = () => end(false)
      tick()
    })
    if (!completed) return null
    // Wait for paint without AXO. A background tab may suspend animation frames.
    const painted = await new Promise(resolve => {
      const timer = setTimeout(() => resolve(false), 1500)
      requestAnimationFrame(() => requestAnimationFrame(() => {
        clearTimeout(timer)
        resolve(true)
      }))
    })
    if (!painted || state.axoWatch?.cancelled || location.href !== expectedUrl) return null
  }
  if (command.kind === 'prompt') {
    // Chrome allows the capture only after the user's gesture on AXO in this tab; say so where the user is.
    state.axoPick?.()
    const help = document.createElement('div')
    help.dataset.axoScreenshotPrompt = ''
    Object.assign(help.style, {
      position: 'fixed', top: '8px', left: '50%', transform: 'translateX(-50%)', zIndex: '2147483647',
      pointerEvents: 'none', background: '#171717', color: '#fff', padding: '7px 12px', borderRadius: '4px',
      font: '14px system-ui',
    })
    help.textContent = 'Snímek AXO: ' + command.message
    root.append(help)
    const remove = () => {
      clearTimeout(expiry)
      help.remove()
      if (state.axoPick === remove) delete state.axoPick
    }
    // A grant can disappear while Chrome awaits the user's toolbar gesture.
    const expiry = window.setTimeout(remove, 120000)
    state.axoPick = remove
    return null
  }
  const scroller = command.mode === 'full' ? state.axoScroller : undefined
  if (scroller && command.kind !== 'restore' && (!scroller.isConnected || scroller.getBoundingClientRect().top !== 0 ||
      scroller.getBoundingClientRect().left !== 0 || scroller.clientHeight !== viewport.clientHeight ||
      scroller.offsetWidth !== viewport.clientWidth)) return null
  let settled = true
  if (command.kind === 'restore' || command.kind === 'scroll') {
    const show = () => {
      showStuck()
      if (!state.axoHidden) return
      for (const [element, [value, priority]] of state.axoHidden) {
        if (value) element.style.setProperty('visibility', value, priority)
        else element.style.removeProperty('visibility')
      }
      delete state.axoHidden
    }
    if (command.kind === 'restore' || command.fallback) {
      clearTimeout(state.axoRestore)
      delete state.axoRestore
    }
    if (command.kind === 'restore') {
      show()
      delete state.axoScroller
    }
    const fallback = command.fallback
    if (fallback) {
      // A revoked grant can block a final executeScript. Leave a local, renewable
      // cleanup in the isolated world so even that path releases the page.
      state.axoRestore = window.setTimeout(() => {
        show()
        const target = scroller ?? window
        target.scrollTo({ left: fallback.x, top: fallback.y, behavior: 'instant' })
        delete state.axoScroller
        delete state.axoRestore
      }, 8000)
    }
    if (command.hideFixed && !state.axoHidden) {
      state.axoHidden = new Map()
      for (const node of document.querySelectorAll('body *')) {
        if (!(node instanceof HTMLElement) || (state.axoWatch?.target && node.contains(state.axoWatch.target))) continue
        const { position, visibility } = getComputedStyle(node)
        if ((position === 'fixed' || ((!fallback || command.includeSticky) && position === 'sticky')) && visibility === 'visible') {
          state.axoHidden.set(node, [node.style.getPropertyValue('visibility'), node.style.getPropertyPriority('visibility')])
          node.style.setProperty('visibility', 'hidden', 'important')
        }
      }
    }
    if (command.stuck) showStuck()
    const target = scroller ?? window
    target.scrollTo({ left: command.x, top: command.y, behavior: 'instant' })
    if (command.settle) settled = await settle(command.settle)
    if (command.stuck) {
      hideStuck()
      await frames()
    }
    if (location.href !== expectedUrl && !(command.kind === 'restore' && command.restoreDocument)) return null
  }

  /** @param {{left: number, top: number, width: number, height: number}} rect */
  function documentRect(rect) {
    return { left: rect.left + scrollX, top: rect.top + scrollY, width: rect.width, height: rect.height }
  }

  /** @type {Rect | undefined} */
  let rect
  if (command.selector) {
    let element
    try { element = document.querySelector(command.selector) } catch { throw new Error('Neplatný CSS selektor.') }
    if (!element) throw new Error('CSS selektor nenašel žádný prvek.')
    if (state.axoWatch) state.axoWatch.target = element
    rect = documentRect(element.getBoundingClientRect())
  }

  if (command.kind === 'select') {
    state.axoPick?.()
    rect = await new Promise((resolve) => {
      const overlay = document.createElement('div')
      // A transparent shield keeps clicks out of embedded documents as well.
      overlay.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;z-index:2147483647!important;pointer-events:auto!important;cursor:crosshair!important;touch-action:none!important'
      overlay.dataset.axoPicker = ''
      const help = document.createElement('div')
      Object.assign(help.style, {
        position: 'absolute', top: '8px', left: '50%', transform: 'translateX(-50%)',
        background: '#171717', color: '#fff', padding: '7px 12px', borderRadius: '4px',
        font: '14px system-ui', whiteSpace: 'nowrap',
      })
      help.textContent = command.mode === 'area' ? 'Přetáhněte oblast · Esc zruší' : 'Klikněte na prvek · Esc zruší'
      const outline = document.createElement('div')
      Object.assign(outline.style, { position: 'absolute', outline: '2px solid #fff', boxShadow: '0 0 0 3px #171717' })
      overlay.append(outline, help)
      root.append(overlay)
      const listeners = new AbortController()
      const options = { capture: true, signal: listeners.signal }
      /** @type {{x: number, y: number} | undefined} */
      let start
      /** @type {Rect | undefined} */
      let selection
      const timer = setTimeout(() => finish(), 90000)
      state.axoPick = () => finish()

      /** @param {Rect} [value] */
      function finish(value) {
        clearTimeout(timer)
        listeners.abort()
        overlay.remove()
        delete state.axoPick
        resolve(value ? documentRect(value) : undefined)
      }

      /** @param {PointerEvent} event */
      function move(event) {
        if (command.mode === 'element') {
          const element = document.elementsFromPoint(event.clientX, event.clientY).find(node => !overlay.contains(node))
          if (state.axoWatch) state.axoWatch.target = element
          selection = element?.getBoundingClientRect()
        } else if (start) {
          const x = Math.max(0, Math.min(root.clientWidth, event.clientX))
          const y = Math.max(0, Math.min(root.clientHeight, event.clientY))
          selection = { left: Math.min(start.x, x), top: Math.min(start.y, y), width: Math.abs(x - start.x), height: Math.abs(y - start.y) }
        }
        if (selection) {
          const label = command.mode === 'area' ? 'Výřez' : 'Prvek'
          help.textContent = label + ' · ' + Math.round(selection.width) + ' × ' + Math.round(selection.height) + ' px · Esc zruší'
        }
        if (selection) Object.assign(outline.style, {
          left: `${selection.left}px`, top: `${selection.top}px`,
          width: `${selection.width}px`, height: `${selection.height}px`,
        })
      }

      /** @param {Event} event */
      function block(event) {
        event.preventDefault()
        event.stopImmediatePropagation()
      }

      window.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') { block(event); finish() }
      }, options)
      window.addEventListener('pointercancel', () => finish(), options)
      window.addEventListener('pointermove', move, options)
      window.addEventListener('pointerdown', (event) => {
        if (event.button !== 0) return
        block(event)
        overlay.setPointerCapture(event.pointerId)
        start = { x: event.clientX, y: event.clientY }
        move(event)
      }, options)
      window.addEventListener('pointerup', (event) => {
        if (!start || event.button !== 0) return
        block(event)
        move(event)
        // Consume the subsequent click so selecting cannot activate page controls.
        window.addEventListener('click', block, { capture: true, once: true })
        setTimeout(() => window.removeEventListener('click', block, true), 0)
        finish(selection)
      }, options)
      window.addEventListener('wheel', (event) => { if (start) block(event) }, { ...options, passive: false })
    })
    if (!rect) return null
  }

  const content = scroller ?? viewport
  return {
    x: scroller?.scrollLeft ?? scrollX, y: scroller?.scrollTop ?? scrollY, innerWidth, innerHeight, quirks: document.compatMode === 'BackCompat', scale: devicePixelRatio, zoom: visualViewport?.scale ?? 1,
    width: content.clientWidth, height: content.clientHeight,
    pageWidth: Math.max(content.scrollWidth, content.clientWidth),
    pageHeight: Math.max(content.scrollHeight, content.clientHeight),
    rect, settled,
  }
}

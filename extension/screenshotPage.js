/** @typedef {{left: number, top: number, width: number, height: number}} Rect */

/**
 * Runs in the selected tab's isolated world. The expected address protects
 * against navigation between a tabs API check and script execution.
 * @param {string} expectedUrl
 * @param {{kind: 'inspect' | 'scroll' | 'restore' | 'select' | 'cancel' | 'prompt', message?: string, selector?: string, mode?: string, x?: number, y?: number, hideFixed?: boolean, fallback?: {x:number,y:number}, restoreDocument?:boolean}} command
 */
export async function screenshotPage(expectedUrl, command) {
  const root = document.documentElement
  const state = /** @type {typeof globalThis & { axoPick?: () => void; axoRestore?: number; axoHidden?: Map<HTMLElement, [string, string]> }} */ (globalThis)

  // Removing AXO's own notice or selection layer needs no address check: a same-document URL change
  // must not leave it behind. Resolves once the page has painted without it.
  if (command.kind === 'cancel') {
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
  if (command.kind === 'restore' || command.kind === 'scroll') {
    const show = () => {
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
    if (command.kind === 'restore') show()
    const fallback = command.fallback
    if (fallback) {
      // A revoked grant can block a final executeScript. Leave a local, renewable
      // cleanup in the isolated world so even that path releases the page.
      state.axoRestore = window.setTimeout(() => {
        show()
        window.scrollTo({ left: fallback.x, top: fallback.y, behavior: 'instant' })
        delete state.axoRestore
      }, 8000)
    }
    if (command.hideFixed && !state.axoHidden) {
      state.axoHidden = new Map()
      for (const node of document.querySelectorAll('body *')) {
        if (!(node instanceof HTMLElement)) continue
        const { position, visibility } = getComputedStyle(node)
        if ((position === 'fixed' || (!fallback && position === 'sticky')) && visibility === 'visible') {
          state.axoHidden.set(node, [node.style.getPropertyValue('visibility'), node.style.getPropertyPriority('visibility')])
          node.style.setProperty('visibility', 'hidden', 'important')
        }
      }
    }
    window.scrollTo({ left: command.x, top: command.y, behavior: 'instant' })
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
    rect = documentRect(element.getBoundingClientRect())
  }

  if (command.kind === 'select') {
    state.axoPick?.()
    rect = await new Promise((resolve) => {
      const overlay = document.createElement('div')
      Object.assign(overlay.style, {
        position: 'fixed', inset: '0', zIndex: '2147483647', pointerEvents: 'none',
      })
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
          selection = document.elementFromPoint(event.clientX, event.clientY)?.getBoundingClientRect()
        } else if (start) {
          const x = Math.max(0, Math.min(root.clientWidth, event.clientX))
          const y = Math.max(0, Math.min(root.clientHeight, event.clientY))
          selection = { left: Math.min(start.x, x), top: Math.min(start.y, y), width: Math.abs(x - start.x), height: Math.abs(y - start.y) }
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
      window.addEventListener('pointermove', move, options)
      window.addEventListener('pointerdown', (event) => {
        if (event.button !== 0) return
        block(event)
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

  return {
    x: scrollX, y: scrollY, innerWidth, innerHeight, quirks: document.compatMode === 'BackCompat', scale: devicePixelRatio, zoom: visualViewport?.scale ?? 1,
    width: root.clientWidth, height: root.clientHeight,
    pageWidth: Math.max(root.scrollWidth, root.clientWidth),
    pageHeight: Math.max(root.scrollHeight, root.clientHeight),
    rect,
  }
}

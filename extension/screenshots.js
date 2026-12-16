import { isHostedApp, parseAppMessage } from './protocol.js'
import { screenshotPage } from './screenshotPage.js'

/** @type {Map<number | undefined, () => void>} */
const grants = new Map()
let busy = false
let lastFrame = 0

/** The gesture Chrome accepts for activeTab; the shortcut is the user's own assignment of the AXO action. */
const gesture = 'klikněte na ikonu AXO v liště prohlížeče nebo použijte zkratku rozšíření AXO (výchozí Alt + Shift + S, na Macu ⌥ Option + Shift + S).'
/** The capture waited for that gesture in the target tab and the user left that tab. */
const leftWaiting = 'Snímání bylo zrušeno: na cílové kartě je nejdřív potřeba potvrdit snímek – ' + gesture

/** @param {chrome.tabs.Tab} tab */
export function grantScreenshot(tab) {
  const grant = grants.get(tab.id)
  if (!grant) return false
  grant()
  return true
}

/**
 * Shared with the Responsive Service (responsive.js, #74): one capture at a time, Chrome's capture rate, and the
 * same user gesture (activeTab) on the selected tab.
 */
export const captureState = {
  get busy() { return busy },
  set busy(value) { busy = value },
  /** Waits until Chrome's captureVisibleTab quota allows the next frame. */
  async pace() {
    await delay(Math.max(0, 600 - (Date.now() - lastFrame)))
    lastFrame = Date.now()
  },
}

/**
 * Waits for the AXO action gesture on a tab, marked by the action badge only (no page notice).
 * @param {number} tabId @param {AbortSignal} signal
 */
export function waitForGesture(tabId, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted()
    void chrome.action.setBadgeText({ tabId, text: '!' }).catch(() => {})
    function clear() {
      grants.delete(tabId)
      void chrome.action.setBadgeText({ tabId, text: '' }).catch(() => {})
    }
    function abort() {
      clear()
      reject(signal.reason)
    }
    grants.set(tabId, () => {
      clear()
      signal.removeEventListener('abort', abort)
      resolve(undefined)
    })
    signal.addEventListener('abort', abort, { once: true })
  })
}

/** @param {number} ms */
function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * @param {chrome.runtime.Port} port
 * @param {() => ({ kind: 'tab', tabId: number } | { kind: 'url', url: string }) | undefined} getSource
 * @param {Set<number>} temporaryTabs
 */
export function attachScreenshots(port, getSource, temporaryTabs) {
  /** @type {AbortController | undefined} */
  let active

  function cancel() {
    active?.abort()
  }

  port.onDisconnect.addListener(cancel)
  /** @param {import('./protocol.js').BridgeMessage} message */
  function send(message) {
    try { port.postMessage(message) } catch { cancel() }
  }

  port.onMessage.addListener((/** @type {unknown} */ received) => {
    const message = parseAppMessage(received)
    if (message?.type === 'AXO_SCREENSHOT_CANCEL') {
      cancel()
      return
    }
    if (message?.type !== 'AXO_SCREENSHOT') return
    const { id, mode, selector } = message
    const source = getSource()
    const workspace = port.sender?.tab
    if (!source || workspace?.id === undefined || busy) {
      send({ type: 'AXO_SCREENSHOT_ERROR', id, error: 'Snímek není dostupný. Vyberte stránku a zkuste to znovu.' })
      return
    }
    busy = true
    const controller = new AbortController()
    active = controller
    const deadline = setTimeout(cancel, 120000)
    capture(source, workspace.id, workspace.windowId, mode, selector, controller, temporaryTabs,
      (payload) => send(/** @type {import('./protocol.js').BridgeMessage} */ ({ ...payload, id }))).then(
      () => send({ type: 'AXO_SCREENSHOT_DONE', id }),
      (failure) => send({ type: 'AXO_SCREENSHOT_ERROR', id,
        error: failure instanceof Error && !controller.signal.aborted ? failure.message
          : controller.signal.reason === leftWaiting ? leftWaiting : 'Snímání bylo zrušeno.' }),
    ).finally(() => {
      clearTimeout(deadline)
      active = undefined
      busy = false
    })
  })

  return cancel
}

/**
 * @param {{ kind: 'tab', tabId: number } | { kind: 'url', url: string }} source
 * @param {number} workspaceId
 * @param {number} workspaceWindow
 * @param {string} mode
 * @param {string} selector
 * @param {AbortController} controller
 * @param {Set<number>} temporaryTabs
 * @param {(message: object) => void} send
 */
async function capture(source, workspaceId, workspaceWindow, mode, selector, controller, temporaryTabs, send) {
  const { signal } = controller
  let temporary
  /** @type {number | undefined} */
  let targetId
  /** @type {number | undefined} */
  let targetWindow
  /** @type {string | undefined} */
  let expectedUrl
  let initial
  let moved = false
  let watching = false
  let interacted = false
  let waiting = false
  /** Removal of the confirmation notice; the capture ends only after it, so a next capture cannot lose its own notice to it. */
  /** @type {Promise<boolean> | undefined} */
  let cleared

  /** @param {{tabId: number, windowId: number}} info */
  function onActivated(info) {
    if (info.windowId === targetWindow && info.tabId !== targetId) controller.abort(waiting ? leftWaiting : undefined)
  }

  /** @param {number} tabId @param {{url?: string}} change */
  function onUpdated(tabId, change) {
    if (tabId === targetId && change.url && change.url !== expectedUrl) controller.abort()
  }

  /** @param {number} tabId */
  function onRemoved(tabId) {
    if (tabId === targetId) controller.abort()
  }

  /** @param {Parameters<typeof screenshotPage>[1]} command */
  async function page(command) {
    const [result] = await chrome.scripting.executeScript({
      target: { tabId: /** @type {number} */ (targetId) },
      func: screenshotPage,
      args: [/** @type {string} */ (expectedUrl), command],
    })
    return result?.result
  }

  async function ensureActive() {
    signal.throwIfAborted()
    const tab = await chrome.tabs.get(/** @type {number} */ (targetId))
    const window = await chrome.windows.get(/** @type {number} */ (targetWindow))
    if (!tab.active || tab.url !== expectedUrl || tab.pendingUrl || !window.focused) {
      throw new Error('Během snímání musí zůstat vybraná karta v popředí.')
    }
    signal.throwIfAborted()
  }

  async function frame() {
    await delay(Math.max(0, 600 - (Date.now() - lastFrame)))
    await ensureActive()
    lastFrame = Date.now()
    const png = await chrome.tabs.captureVisibleTab(/** @type {number} */ (targetWindow), { format: 'png' })
    await ensureActive()
    return png
  }

  function waitForGrant() {
    return new Promise((resolve, reject) => {
      signal.throwIfAborted()
      const tabId = /** @type {number} */ (targetId)
      // The instruction in AXO is hidden behind the target tab: show it on the tab and its AXO icon too.
      // The page notice needs access to the site; without it only the badge shows.
      waiting = true
      void chrome.action.setBadgeText({ tabId, text: '!' }).catch(() => {})
      const shown = page({ kind: 'prompt', message: gesture[0].toUpperCase() + gesture.slice(1) }).then(() => true, () => false)
      // Removes the badge and, once it was shown, the notice: resolves true when the page painted without it.
      function clear() {
        cleared ??= (async () => {
          waiting = false
          grants.delete(targetId)
          void chrome.action.setBadgeText({ tabId, text: '' }).catch(() => {})
          return !await shown || page({ kind: 'cancel' }).then(() => true, () => false)
        })()
        return cleared
      }
      function abort() {
        void clear()
        reject(signal.reason)
      }
      grants.set(targetId, () => {
        void clear().then((removed) => {
          // A cancellation while the notice was removed wins (abort already rejected).
          if (signal.aborted) return
          signal.removeEventListener('abort', abort)
          if (removed) resolve(undefined)
          else reject(new Error('Upozornění AXO se nepodařilo odstranit ze stránky. Zkuste snímek znovu.'))
        })
      })
      signal.addEventListener('abort', abort, { once: true })
      send({ type: 'AXO_SCREENSHOT_STATUS', message: gesture[0].toUpperCase() + gesture.slice(1) })
    })
  }

  function cancelPicker() {
    if (interacted) void page({ kind: 'cancel' }).catch(() => {})
  }

  try {
    let tab
    if (source.kind === 'tab') {
      if (temporaryTabs.has(source.tabId)) throw new Error('Vybraná karta není dostupná.')
      tab = await chrome.tabs.get(source.tabId)
    } else {
      const tabs = await chrome.tabs.query({ windowId: workspaceWindow })
      tab = tabs.find(({ id, url, pendingUrl, incognito }) => id !== workspaceId && !temporaryTabs.has(/** @type {number} */ (id)) &&
        !pendingUrl && !incognito && url === source.url)
      if (!tab) {
        tab = await chrome.tabs.create({ windowId: workspaceWindow, active: false, url: 'about:blank' })
        if (tab.id === undefined) throw new Error('Kartu se nepodařilo otevřít.')
        temporary = tab.id
        temporaryTabs.add(temporary)
        await chrome.tabs.update(temporary, { url: source.url })
      }
    }

    if (tab.id === undefined || tab.incognito) throw new Error('Vybraná karta není dostupná.')
    targetId = tab.id
    targetWindow = tab.windowId
    const loadDeadline = Date.now() + 15000
    do {
      signal.throwIfAborted()
      tab = await chrome.tabs.get(targetId)
      if (tab.status === 'complete' && !tab.pendingUrl && /^https?:\/\//i.test(tab.url ?? '')) break
      if (Date.now() >= loadDeadline) throw new Error('Stránku se nepodařilo načíst.')
      await delay(100)
    } while (true)
    expectedUrl = tab.url
    if (isHostedApp(expectedUrl)) {
      throw new Error('Vyberte webovou stránku mimo pracovní plochu AXO.')
    }
    if (source.kind === 'url' && !temporary && expectedUrl !== source.url) {
      throw new Error('Vybraná adresa se změnila.')
    }
    await chrome.tabs.update(targetId, { active: true })
    await chrome.windows.update(targetWindow, { focused: true })
    chrome.tabs.onActivated.addListener(onActivated)
    chrome.tabs.onUpdated.addListener(onUpdated)
    chrome.tabs.onRemoved.addListener(onRemoved)
    signal.addEventListener('abort', cancelPicker, { once: true })
    watching = true

    await delay(150)
    let first
    try {
      first = await frame()
    } catch (failure) {
      if (!(failure instanceof Error) || !failure.message.includes('activeTab')) throw failure
      await waitForGrant()
      signal.throwIfAborted()
      if (mode === 'viewport') first = await frame()
    }
    send({ type: 'AXO_SCREENSHOT_STATUS', message: 'Pořizování snímku…' })
    if (mode === 'viewport') {
      send({ type: 'AXO_SCREENSHOT_FRAME', png: first })
      return
    }

    initial = await page({ kind: 'inspect', selector })
    // A cancellation during the read must not open the selection layer afterwards.
    signal.throwIfAborted()
    if (!initial) throw new Error('Stránka se změnila.')
    let area = initial.rect
    if (mode === 'full') {
      area = { left: 0, top: 0, width: initial.pageWidth, height: initial.pageHeight }
    } else if (!selector) {
      interacted = true
      send({ type: 'AXO_SCREENSHOT_STATUS', message: 'Vyberte na stránce prvek nebo oblast. Esc výběr zruší.' })
      const picked = await page({ kind: 'select', mode })
      interacted = false
      signal.throwIfAborted()
      area = picked?.rect
    }
    if (!area || area.width < 1 || area.height < 1) throw new Error('Nebyla vybrána viditelná oblast.')

    const left = Math.max(0, Math.floor(area.left))
    const top = Math.max(0, Math.floor(area.top))
    const right = Math.min(initial.pageWidth, Math.ceil(area.left + area.width))
    const bottom = Math.min(initial.pageHeight, Math.ceil(area.top + area.height))
    const width = right - left
    const height = bottom - top
    send({ type: 'AXO_SCREENSHOT_STATUS', message: 'Pořizování snímku…' })
    for (const { x, y, clipWidth, clipHeight } of screenshotTiles(initial, width, height, left, top)) {
      await ensureActive()
      let current = mode === 'full' ? undefined : await page({ kind: 'inspect' })
      if (!current || x < current.x || y < current.y ||
        x + clipWidth > current.x + current.width || y + clipHeight > current.y + current.height) {
        const hideFixed = mode === 'full' && (x !== left || y !== top)
        moved = true
        current = await page({ kind: 'scroll', x, y, hideFixed })
      }
      if (!current || current.width !== initial.width || current.height !== initial.height ||
        current.innerWidth !== initial.innerWidth || current.innerHeight !== initial.innerHeight) {
        throw new Error('Rozměry stránky se během snímání změnily.')
      }
      if (x < current.x || y < current.y || x + clipWidth > current.x + current.width + 0.5 ||
        y + clipHeight > current.y + current.height + 0.5) {
        throw new Error('Stránku nelze posunout do požadované oblasti.')
      }
      await delay(100)
      const png = await frame()
      send({ type: 'AXO_SCREENSHOT_FRAME', png, region: {
        width, height, viewportWidth: current.innerWidth, viewportHeight: current.innerHeight,
        sourceX: x - current.x, sourceY: y - current.y,
        x: x - left, y: y - top, clipWidth, clipHeight,
      } })
    }
  } finally {
    grants.delete(targetId)
    await cleared
    signal.removeEventListener('abort', cancelPicker)
    if (watching) {
      chrome.tabs.onActivated.removeListener(onActivated)
      chrome.tabs.onUpdated.removeListener(onUpdated)
      chrome.tabs.onRemoved.removeListener(onRemoved)
    }
    if ((moved || interacted) && targetId !== undefined) {
      await page({ kind: 'cancel' }).catch(() => {})
      if (moved && initial) await page({ kind: 'restore', x: initial.x, y: initial.y }).catch(() => {})
    }
    const targetWasActive = targetId !== undefined &&
      (await chrome.tabs.get(targetId).catch(() => undefined))?.active === true &&
      targetWindow !== undefined && (await chrome.windows.get(targetWindow).catch(() => undefined))?.focused === true
    if (temporary !== undefined) {
      await chrome.tabs.remove(temporary).catch(() => {})
      temporaryTabs.delete(temporary)
    }
    if (targetWasActive) {
      await chrome.tabs.update(workspaceId, { active: true }).catch(() => {})
      await chrome.windows.update(workspaceWindow, { focused: true }).catch(() => {})
    }
  }
}

/** Shared traversal for full pages and cropped screenshots. Coordinates are CSS pixels.
 * @param {{width:number,height:number}} viewport @param {number} width @param {number} height
 * `maxTiles`: the element tool keeps 36; full-page responsive renders of long pages need more (#86). */
export function screenshotTiles(viewport, width, height, left = 0, top = 0, maxTiles = 36) {
  const columns = Math.ceil(width / viewport.width)
  const rows = Math.ceil(height / viewport.height)
  if (viewport.width < 1 || viewport.height < 1 || width < 1 || height < 1 ||
      width * height > 32_000_000 || columns * rows > maxTiles) {
    throw new Error('Oblast je příliš velká nebo není viditelná.')
  }
  const tiles = []
  for (let y = top; y < top + height; y += viewport.height) {
    for (let x = left; x < left + width; x += viewport.width) {
      tiles.push({ x, y, clipWidth: Math.min(viewport.width, left + width - x),
        clipHeight: Math.min(viewport.height, top + height - y) })
    }
  }
  return tiles
}

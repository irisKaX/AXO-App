import { accessState, accessLost } from './siteAccess.js'
import { isHostedApp, parseAppMessage } from './protocol.js'
import { captureState, screenshotTiles, waitForGesture } from './screenshots.js'
import { screenshotPage } from './screenshotPage.js'

/**
 * Responsive Service (#74): real renders of the selected tab at several viewport widths, without new permissions.
 *
 * Chrome captures a tab only with `activeTab` (or `<all_urls>`, which AXO does not request). A new window would be
 * rendered at the right width but cannot be captured, so after the user's AXO gesture on the selected tab, that same
 * tab is moved into a temporary popup window, the window is resized to each width, the document is captured in tiles,
 * and the tab is moved back to its place. The tab keeps its session (an authorized CMS preview stays signed in,
 * nothing is copied), its state and scroll position; it is re-laid out, not reloaded. This is desktop Chrome at a
 * narrower width, not device emulation (user agent, pixel ratio and touch stay those of the computer). The actual
 * viewport width is measured and reported. #86: when the screen cannot hold the window (desktop 1440 on a smaller
 * display) or the browser's minimum window width is larger (mobile 390), this tab's zoom, scoped to the tab, brings the
 * CSS viewport to the requested width; the factor is reported with the frame and the user's zoom is restored. A failure
 * limited to one width (`AXO_RESPONSIVE_SKIP`) does not stop the other widths.
 */

const gesture = 'Potvrďte náhledy kliknutím na ikonu AXO v liště prohlížeče nebo zkratkou rozšíření AXO (výchozí Alt + Shift + S).'
export const MIN_WIDTH = 320
export const MAX_WIDTH = 1920

/** @param {number} ms */
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** #86: a failure limited to one width; the remaining widths are still captured. */
class WidthError extends Error {}
/** #94 I11: the document changed its size or position while this width was captured; it is captured once more. */
class LayoutChange extends WidthError {}

/**
 * #94 I11: the evidence of a failed width, the same in Page Inspector and Preflight. Geometry only: no page content,
 * address or personal data.
 * @param {{ phase: string, requested: number, viewport?: number, zoom?: number, before?: string, after?: string, retried?: boolean }} detail
 */
function evidence({ phase, requested, viewport, zoom, before, after, retried }) {
  return [phase, 'požadováno ' + requested + ' px' + (viewport !== undefined ? ', zobrazení ' + viewport + ' CSS px' : ''),
    zoom !== undefined ? 'přiblížení karty ' + Math.round(zoom * 100) + ' %' : '',
    before ? 'stránka ' + before + (after && after !== before ? ' → ' + after : '') + ' CSS px' : '',
    retried ? 'po novém změření a opakování' : ''].filter(Boolean).join(' · ')
}
/** @param {{ pageWidth: number, pageHeight: number }} view */
const size = (view) => view.pageWidth + ' × ' + view.pageHeight

/**
 * @param {chrome.runtime.Port} port
 * @param {() => ({ tabId: number, documentId: string }) | undefined} getSource
 * @param {Set<number>} temporaryTabs
 */
export function attachResponsive(port, getSource, temporaryTabs) {
  /** @type {AbortController | undefined} */
  let active
  const cancel = () => active?.abort()
  port.onDisconnect.addListener(cancel)
  /** @param {object} message */
  function send(message) {
    try { port.postMessage(message) } catch { cancel() }
  }

  port.onMessage.addListener((/** @type {unknown} */ received) => {
    const message = parseAppMessage(received)
    if (message?.type === 'AXO_RESPONSIVE_CANCEL') return cancel()
    if (message?.type !== 'AXO_RESPONSIVE') return
    const { id, widths } = message
    const source = getSource()
    const workspace = port.sender?.tab
    if (!source || !workspace || temporaryTabs.has(source.tabId)) {
      send({ type: 'AXO_RESPONSIVE_ERROR', id, error: 'Náhledy šířek vyžadují otevřenou vybranou kartu.' })
      return
    }
    if (captureState.busy) {
      send({ type: 'AXO_RESPONSIVE_ERROR', id, error: 'Probíhá jiné snímání. Zkuste to znovu po jeho dokončení.' })
      return
    }
    captureState.busy = true
    const controller = new AbortController()
    active = controller
    let phase = 'Kontrola karty a přístupu'
    /** @param {string} step */
    function status(step) {
      phase = step
      send({ type:'AXO_RESPONSIVE_STATUS', id, message:step })
    }
    let timedOut = false
    const deadline = setTimeout(() => { timedOut = true; cancel() }, 300000)
    render(source.tabId, source.documentId, widths, controller, workspace, (payload) => send({ ...payload, id }), status).then(
      () => send({ type: 'AXO_RESPONSIVE_DONE', id }),
      (failure) => send({ type: 'AXO_RESPONSIVE_ERROR', id,
        error: phase + ' · ' + (failure instanceof Error && failure.name !== 'AbortError' ? failure.message :
          timedOut ? 'Vypršel limit pěti minut.' : 'Náhledy byly zrušeny.') }),
    ).finally(() => {
      clearTimeout(deadline)
      active = undefined
      captureState.busy = false
    })
  })
  return cancel
}

/**
 * @param {number} tabId @param {string} documentId @param {number[]} widths @param {AbortController} controller
 * @param {(step:string) => void} status
 * @param {chrome.tabs.Tab | undefined} workspace @param {(message: object) => void} send
 */
async function render(tabId, documentId, widths, controller, workspace, send, status) {
  const { signal } = controller
  const tab = await chrome.tabs.get(tabId)
  if (tab.incognito || tab.status !== 'complete' || tab.pendingUrl || !/^https?:\/\//i.test(tab.url ?? '') || isHostedApp(tab.url ?? '')) {
    throw new Error('Vybraná karta není načtená webová stránka.')
  }
  const expectedUrl = /** @type {string} */ (tab.url)
  const grant = await accessState(expectedUrl)
  if (!grant.granted) throw new Error('Přístup k webu není dostupný.')
  if ((await chrome.windows.get(tab.windowId)).type !== 'normal') throw new Error('Použijte běžné okno prohlížeče.')
  const home = { windowId: tab.windowId, index: tab.index, active: tab.active }
  // Moving the only tab out would close its window; the user's window must stay as it is.
  if ((await chrome.tabs.query({ windowId: home.windowId })).length < 2) {
    throw new Error('Karta je v okně sama. Otevřete ji v okně s další kartou a zkuste to znovu.')
  }
  /** @type {number | undefined} */
  let popup
  let moved = false
  /** @param {{tabId:number,windowId:number}} info */
  const onActivated = info => {
    if (info.windowId === (popup ?? home.windowId) && info.tabId !== tabId) {
      controller.abort(new Error('Byla aktivována jiná karta. Při snímání ponechte cílovou kartu aktivní.'))
    }
  }
  const abort = () => { throw signal.reason ?? new Error('Náhledy byly zrušeny.') }
  /** @param {number} id @param {{ url?: string }} change */
  const onUpdated = (id, change) => { if (id === tabId && change.url && change.url !== expectedUrl) stop('Stránka se během náhledů změnila.') }
  /** @param {number} id */
  const onRemoved = (id) => { if (id === tabId) stop('Karta byla zavřena.') }
  /** @param {number} id */
  const onWindowRemoved = (id) => { if (id === popup) stop('Okno náhledu bylo zavřeno.') }
  /** @type {string | undefined} */
  let stopped
  /** @param {string} reason */
  function stop(reason) { stopped ??= reason }
  function check() {
    if (signal.aborted) abort()
    if (stopped) throw new Error(stopped)
  }
  /** @param {number} windowId */
  async function verify(windowId) {
    check()
    const current = await chrome.tabs.get(tabId)
    if (!current.active || current.windowId !== windowId || current.pendingUrl || current.url !== expectedUrl ||
        current.status !== 'complete' || current.pinned || current.groupId !== -1 ||
        ('splitViewId' in current && current.splitViewId !== -1 && current.splitViewId !== undefined) ||
        current.incognito) throw new Error('Vyžaduje se nezměněná aktivní karta bez připnutí, skupiny nebo rozděleného zobrazení.')
    if (await accessLost(grant)) throw new Error('Během snímání byl odebrán přístup k webu.')
    check()
  }
  /** @param {Parameters<typeof screenshotPage>[1]} command */
  async function inject(command) {
    const [result] = await chrome.scripting.executeScript({
      target: { tabId, documentIds: [documentId] }, func: screenshotPage, args: [expectedUrl, command],
    })
    if (result?.documentId !== documentId) throw new Error('Stránka se během náhledů změnila.')
    return result.result
  }
  /** @param {Parameters<typeof screenshotPage>[1]} command */
  async function page(command = { kind: 'inspect' }) {
    const value = await inject(command)
    if (!value) throw new Error('Stránka se během náhledů změnila.')
    return value
  }
  /** @type {{x:number,y:number} | undefined} */
  let original
  /** @type {{ factor:number, settings:chrome.tabs.ZoomSettings } | undefined} */
  let zoomed
  const previous = (await chrome.tabs.query({ windowId: home.windowId, active: true }))[0]?.id

  chrome.tabs.onUpdated.addListener(onUpdated)
  chrome.tabs.onRemoved.addListener(onRemoved)
  chrome.windows.onRemoved.addListener(onWindowRemoved)
  try {
    // The gesture is needed once per tab; a capture attempt in its own window tells whether it is there.
    await chrome.tabs.update(tabId, { active: true })
    await chrome.windows.update(home.windowId, { focused: true })
    await verify(home.windowId)
    await page()
    status('Ověření oprávnění ke snímání')
    await captureState.pace()
    await verify(home.windowId)
    chrome.tabs.onActivated.addListener(onActivated)
    try {
      await chrome.tabs.captureVisibleTab(home.windowId, { format: 'png' })
    } catch (failure) {
      if (!(failure instanceof Error) || !failure.message.includes('activeTab')) throw failure
      // AXO itself is now in the background. Show the instruction on the
      // authorized document, and remove it before measuring or capturing.
      status(gesture)
      const notice = inject({ kind:'prompt', message:gesture }).catch(() => undefined)
      try {
        await waitForGesture(tabId, signal)
      } finally {
        await notice
        await inject({ kind:'cancel' })
      }
      await verify(home.windowId)
      await page()
    }
    check()
    status('Přesun karty do okna náhledu')
    const height = Math.min(900, Math.max(600, (await chrome.windows.get(home.windowId)).height ?? 900))
    await verify(home.windowId)
    if ((await chrome.tabs.query({ windowId: home.windowId })).length < 2) throw new Error('Karta je v okně sama.')
    check()
    const before = await page()
    original = { x: before.x, y: before.y }
    check()
    chrome.tabs.onActivated.removeListener(onActivated)
    const created = await chrome.windows.create({ tabId, type: 'popup', width: widths[0], height, focused: true })
    popup = created?.id
    if (popup === undefined) throw new Error('Okno náhledu se nepodařilo otevřít.')
    moved = true
    chrome.tabs.onActivated.addListener(onActivated)
    // #86: a width the window cannot reach on this screen (too wide, or below the browser's minimum) is reached by
    // this tab's own zoom, scoped to the tab and restored afterwards. The page then lays out at the requested CSS width.
    const zoomSettings = await chrome.tabs.getZoomSettings(tabId)
    zoomed = { factor: await chrome.tabs.getZoom(tabId), settings: zoomSettings }
    /** @param {number} requested @param {number} zoom @param {boolean} retried */
    async function captureWidth(requested, zoom, retried) {
      await verify(/** @type {number} */ (popup))
      // Late content only makes a page longer: one already beyond the limits is refused before the walk.
      const first = await page()
      const tooLong = { requested, viewport: first.innerWidth, zoom, before: size(first), retried,
        phase: 'Stránka je v této šířce příliš dlouhá pro úplný náhled (limit 120 částí a 32 milionů CSS px)' }
      try { screenshotTiles(first, first.pageWidth, first.pageHeight, 0, 0, 120) } catch { throw new WidthError(evidence(tooLong)) }
      // Lazy content loads as it comes into view: walk down once (bounded) in short steps, each a separate command,
      // so a stop in AXO halts the walk at the next step; then measure a settled render from the top.
      const walkEnd = Date.now() + 15000
      for (let step = 0, y = 0; step < 40 && Date.now() < walkEnd; step++) {
        await verify(/** @type {number} */ (popup))
        const at = await page({ kind:'scroll', x:0, y, settle: Math.max(50, Math.min(800, walkEnd - Date.now())), fallback: original })
        if (at.y + at.innerHeight >= at.pageHeight - 1 || at.y < y - 1) break
        y = at.y + at.innerHeight
      }
      await verify(/** @type {number} */ (popup))
      const view = await page({ kind:'scroll', x:0, y:0, settle: 2500, fallback: original })
      await verify(/** @type {number} */ (popup))
      const { pageWidth, pageHeight, innerWidth, innerHeight, scale } = view
      const base = { requested, viewport: innerWidth, zoom, before: size(view), retried }
      if (view.width > innerWidth || view.height > innerHeight || view.quirks) {
        throw new WidthError(evidence({ ...base, phase: 'Rozměry dokumentu nelze spolehlivě ověřit v tomto režimu stránky' }))
      }
      if (view.zoom !== 1) throw new WidthError('Stránka je přiblížená gestem. Vraťte přiblížení na 100 % a zkuste to znovu.')
      // A long page is composed at a reduced resolution in AXO; only an unbounded one is refused.
      let tiles
      try { tiles = screenshotTiles(view, pageWidth, pageHeight, 0, 0, 120) } catch {
        throw new WidthError(evidence({ ...tooLong, ...base }))
      }
      const capturedAt = Date.now()
      for (const [index, tile] of tiles.entries()) {
        const { x, y, clipWidth, clipHeight } = tile
        const part = 'část ' + (index + 1) + ' / ' + tiles.length
        status(innerWidth + ' px · ' + part)
        await verify(/** @type {number} */ (popup))
        // Fixed elements show in the first part only; sticky ones are hidden only where they are stuck (#94 I11).
        // #94 I11 review: a part is captured only from a settled render (visible images loaded, short animations
        // finished). The settle is tried three times (7.5 s at most); then this width fails with the reason.
        let ready = false
        for (let attempt = 0; attempt < 3 && !ready; attempt++) {
          if (attempt) await verify(/** @type {number} */ (popup))
          ready = (await page({ kind:'scroll', x, y, hideFixed: index > 0, stuck: true, settle: 2500, fallback: original })).settled
        }
        if (!ready) {
          throw new WidthError(evidence({ ...base, phase: 'Obsah se v této šířce neustálil do 7,5 s: viditelný obrázek, písmo nebo ' +
            'animace se nedokončily (' + part + ')' }))
        }
        await captureState.pace()
        await verify(/** @type {number} */ (popup))
        const current = await page()
        if (current.innerWidth !== innerWidth || current.innerHeight !== innerHeight || current.scale !== scale ||
            current.zoom !== 1 || current.width !== view.width || current.height !== view.height ||
            current.pageWidth !== pageWidth || current.pageHeight !== pageHeight ||
            // A zoomed tab scrolls in fractions of a CSS pixel.
            x < current.x - 0.5 || y < current.y - 0.5 || x + clipWidth > current.x + current.width + 0.5 ||
            y + clipHeight > current.y + current.height + 0.5) {
          throw new LayoutChange(evidence({ ...base, after: size(current), viewport: current.innerWidth,
            phase: 'Rozložení nebo posun se během snímání změnil (' + part + ')' }))
        }
        check()
        const png = await chrome.tabs.captureVisibleTab(/** @type {number} */ (popup), { format:'png' })
        await verify(/** @type {number} */ (popup))
        const after = await page()
        if (JSON.stringify(current) !== JSON.stringify(after)) {
          throw new LayoutChange(evidence({ ...base, after: size(after), phase: 'Rozložení se změnilo během pořízení (' + part + ')' }))
        }
        check()
        send({ type:'AXO_RESPONSIVE_TILE', requested, png, region: { ...tile, width:pageWidth, height:pageHeight,
          viewportWidth:innerWidth, viewportHeight:innerHeight, sourceX:Math.max(0, x-current.x), sourceY:Math.max(0, y-current.y) } })
      }
      await page({ kind:'restore', x:0, y:0, fallback:original, restoreDocument:true })
      check()
      send({ type:'AXO_RESPONSIVE_FRAME', requested, viewportWidth:innerWidth, viewportHeight:innerHeight,
        layout: { width:view.width, content:pageWidth }, pageHeight, capturedAt, zoom: Math.round(zoom * 1000) / 1000 })
    }
    for (const requested of widths) {
      check()
      status('Příprava šířky ' + requested + ' px')
      try {
        if (zoomed && await chrome.tabs.getZoom(tabId) !== zoomed.factor) {
          await chrome.tabs.setZoom(tabId, zoomed.factor)
          await delay(200)
        }
        await chrome.windows.update(/** @type {number} */ (popup), { width: requested, height })
        await delay(250)
        // Window frames differ by system: correct the outer width once so the viewport gets the requested width.
        let view = await page()
        if (view.innerWidth !== requested) {
          const outer = (await chrome.windows.get(/** @type {number} */ (popup))).width ?? requested
          await chrome.windows.update(/** @type {number} */ (popup), { width: outer + requested - view.innerWidth })
          await delay(250)
          view = await page()
        }
        let zoom = await chrome.tabs.getZoom(tabId)
        for (let attempt = 0; attempt < 3 && view.innerWidth !== requested; attempt++) {
          const factor = Math.min(5, Math.max(0.25, zoom * view.innerWidth / requested))
          if (Math.abs(factor - zoom) < 0.0005) break
          if (zoomSettings.scope !== 'per-tab') await chrome.tabs.setZoomSettings(tabId, { mode:'automatic', scope:'per-tab' })
          await chrome.tabs.setZoom(tabId, factor)
          zoom = factor
          await delay(300)
          view = await page()
        }
        // #94 I11: let lazy content load (one bounded walk down the page), then measure a settled render from the top.
        // A width whose layout changes while it is captured is discarded, measured again and captured once more.
        for (let attempt = 0; ; attempt++) {
          try {
            await captureWidth(requested, zoom, attempt > 0)
            break
          } catch (failure) {
            if (!(failure instanceof LayoutChange) || attempt > 0 || signal.aborted || stopped) throw failure
            await page({ kind:'restore', x:0, y:0, fallback:original, restoreDocument:true }).catch(() => {})
            check()
            send({ type:'AXO_RESPONSIVE_RESTART', requested, reason: failure.message })
            status('Rozložení se změnilo, šířku ' + requested + ' px snímám znovu')
          }
        }
      } catch (failure) {
        // #86: a failure of this width alone is reported and the next width continues; anything else stops the run.
        if (!(failure instanceof WidthError) || signal.aborted || stopped) throw failure
        await page({ kind:'restore', x:0, y:0, fallback:original, restoreDocument:true }).catch(() => {})
        send({ type:'AXO_RESPONSIVE_SKIP', requested, error: failure.message })
      }
    }
  } finally {
    chrome.tabs.onActivated.removeListener(onActivated)
    chrome.tabs.onUpdated.removeListener(onUpdated)
    chrome.tabs.onRemoved.removeListener(onRemoved)
    chrome.windows.onRemoved.removeListener(onWindowRemoved)
    if (zoomed) {
      // Back to the user's own zoom and its scope (per site by default), whatever happened above.
      const { factor, settings } = zoomed
      await chrome.tabs.setZoom(tabId, factor).catch(() => {})
      if (settings.scope && settings.scope !== 'per-tab') await chrome.tabs.setZoomSettings(tabId, { mode:settings.mode, scope:settings.scope }).catch(() => {})
    }
    const currentWindow = (await chrome.tabs.get(tabId).catch(() => undefined))?.windowId
    let restored = !moved || currentWindow === popup || currentWindow === home.windowId
    if (moved && currentWindow === popup) {
      // Back to its place; if that window is gone meanwhile, into a normal window of its own.
      const back = await chrome.tabs.move(tabId, { windowId: home.windowId, index: home.index }).then(() => true, () => false)
      if (!back) {
        restored = false
        await chrome.windows.create({ tabId, type: 'normal', focused: true }).catch(() => {})
      }
      else if (home.active) await chrome.tabs.update(tabId, { active: true }).catch(() => {})
    }
    let positionRestored = true
    if (moved && original) {
      // Resizing back can clamp the scroll. Restore after moving, against the same
      // document only. On failure leave the tab open and tell the user.
      const { x, y } = original
      await delay(220)
      try {
        await page({ kind:'restore', x, y, restoreDocument:true })
        await delay(100)
        const actual = await page()
        positionRestored = Math.abs(x-actual.x) < 1 && Math.abs(y-actual.y) < 1
      } catch { positionRestored = false }
    }
    if (previous !== undefined && previous !== tabId &&
        (await chrome.tabs.get(previous).catch(() => undefined))?.windowId === home.windowId) {
      await chrome.tabs.update(previous, { active:true }).catch(() => {})
    }
    // Chrome closes an empty popup automatically. Never close a window that could still own a user tab.
    if (workspace?.id !== undefined) {
      await chrome.tabs.update(workspace.id, { active: true }).catch(() => {})
      if (workspace.windowId !== undefined) await chrome.windows.update(workspace.windowId, { focused: true }).catch(() => {})
    }
    if (!positionRestored && restored) throw new Error('Původní pozici posunu se nepodařilo ověřit. Zkontrolujte kartu.')
    if (!restored) throw new Error('Kartu se nepodařilo vrátit na původní místo. Zkontrolujte okna prohlížeče.')
  }
}

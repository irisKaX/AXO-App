import { openTabPanel, panelTabId } from './tabPanel.js'
import { hasUrlVariant } from './protocol.js'
import { attachColorPicker, grantColorPicker } from './colorPicker.js'
import { installXrayLaunch } from './xrayLaunch.js'
import { attachScreenshots, grantScreenshot } from './screenshots.js'
import { attachResponsive } from './responsive.js'
import { readImage } from './webImages.js'
import { fetchSitePage, SiteError, siteOrigin } from './sitePages.js'
import { CAPABILITIES, HOSTED_APP, isHostedApp, NATIVE_APP, parseAppMessage, PORT_NAME, PROTOCOL } from './protocol.js'
import { settingsAccess, accessLost, accessState, missingAccess, onAccessRemoved, requestAccess, revokeAccess, watchAccess } from './siteAccess.js'
import { patternCovers } from './protocol.js'

const nativeAppUrl = new URL(chrome.runtime.getURL(NATIVE_APP))
const version = chrome.runtime.getManifest().version
let pendingOpen = Promise.resolve()
const temporaryTabs = new Set()

function openApp() {
  pendingOpen = pendingOpen.catch(() => {}).then(async () => {
    const tabs = await chrome.tabs.query({})
    for (const tab of tabs) {
      if (tab.id === undefined || (tab.pendingUrl || tab.url || '').split('#')[0] !== nativeAppUrl.href) continue
      try {
        await chrome.tabs.update(tab.id, { active: true })
        await chrome.windows.update(tab.windowId, { focused: true })
        return
      } catch {
        // The tab or window may have closed during activation.
      }
    }
    await chrome.tabs.create({ url: nativeAppUrl.href })
  })
  return pendingOpen
}

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === 'open-side-panel' && tab?.id !== undefined && !tab.incognito && pageUrl(tab.url)) {
    void openTabPanel(tab.id).catch(() => console.error('AXO Side Panel could not be opened.'))
  }
})

const takeXray = installXrayLaunch(isNativeAppSender, pageUrl)

chrome.action.onClicked.addListener((tab) => {
  if (grantScreenshot(tab) || grantColorPicker(tab)) return
  void openApp().catch(() => console.error('AXO could not be opened.'))
})

/** @param {unknown} value */
function pageUrl(value) {
  if (typeof value !== 'string' || value.length > 8192) return
  try {
    const url = new URL(value)
    if ((url.protocol === 'https:' || url.protocol === 'http:') &&
        !url.username && !url.password && !isHostedApp(url.href)) return url
  } catch {
    // Invalid addresses are ineligible.
  }
}

/** @param {chrome.runtime.MessageSender | undefined} sender */
function isAppSender(sender) {
  return sender?.frameId === 0 && !sender.tab?.incognito && sender.origin === new URL(HOSTED_APP).origin && isHostedApp(sender.url)
}

/** AXO packaged in this extension, in the top frame of a normal tab. @param {chrome.runtime.MessageSender | undefined} sender */
function isNativeAppSender(sender) {
  // A native panel has no containing tab. Only the exact packaged panel document is trusted here.
  if (sender?.id === chrome.runtime.id && panelTabId(sender.url) !== undefined &&
      !sender.tab && !chrome.extension.inIncognitoContext) return true
  if (sender?.id !== chrome.runtime.id || sender.frameId !== 0 || !sender.tab || sender.tab.incognito || !sender.url) return false
  try {
    const url = new URL(sender.url)
    return url.origin === nativeAppUrl.origin && url.pathname === nativeAppUrl.pathname
  } catch {
    return false
  }
}

/** @type {import('./protocol.js').Hello} */
const hello = { protocol: PROTOCOL, version, capabilities: [...CAPABILITIES] }

/** @param {unknown} message */
const isHello = (message) => Boolean(message) && typeof message === 'object' &&
  /** @type {{ type?: unknown }} */ (message).type === 'AXO_HELLO' && Object.keys(/** @type {object} */ (message)).length === 1

/** @param {chrome.tabs.Tab} tab @param {boolean} native */
function availableTab(tab, native) {
  if (tab.id === undefined || tab.incognito || temporaryTabs.has(tab.id)) return
  const url = pageUrl(tab.pendingUrl || tab.url)
  if (!url) return
  const hasQuery = hasUrlVariant(url)
  // P0.3: only an exact numeric pagination is named, so a failed read of the tab belongs to its own variant.
  const pageVariant = /^\?page=[1-9]\d{0,8}$/.test(url.search) && !url.hash ? url.search : undefined
  url.search = ''
  url.hash = ''
  return { id: tab.id, ...(native && { windowId: tab.windowId }), title: tab.title?.slice(0, 512) ?? '', url: url.href, hasQuery,
    ...(pageVariant && { pageVariant }) }
}

class PageError extends Error {
  /** @param {string} message @param {string} [access] the origin Data Bridge may not read */
  constructor(message, access) {
    super(message)
    this.access = access
  }
}

/** @param {string} origin */
const noAccess = (origin) => new PageError(`AXO nemá přístup k webu ${new URL(origin).host}.`, origin)

/** @param {number} tabId @param {AbortSignal} signal @param {ReturnType<typeof takeXray>} [handoff] */
async function readTab(tabId, signal, native = false, waitForNavigation = false, handoff) {
  for (;;) {
    signal.throwIfAborted()
    const tab = await chrome.tabs.get(tabId)
    if (handoff && (handoff.expires < Date.now() || tab.id !== handoff.id || tab.url !== handoff.url ||
        tab.pendingUrl || await accessLost(handoff.grant))) throw new PageError('Stránka nebo přístup se změnily.')
    if (tab.incognito) throw new PageError('This tab is unavailable.')
    if (tab.status === 'complete' && !tab.pendingUrl && !(waitForNavigation && tab.url === 'about:blank')) {
      if (!tab.url || !pageUrl(tab.url)) throw new PageError('This page cannot be analyzed.')
      // Read with the site's access (not only the user's click on the tab): delivery checks it again.
      // Access AXO ended but Chrome still holds is never used, not even after a click on the tab.
      const access = await accessState(tab.url)
      if (access.blocked && access.origin) throw noAccess(access.origin)
      let injection
      try {
        const [loaded] = await chrome.scripting.executeScript({ target: { tabId, ...(handoff && {documentIds:[handoff.documentId]}) }, files: ['app/content.js'] })
        ;[injection] = await chrome.scripting.executeScript({
          target: { tabId, documentIds: [loaded.documentId] },
          func: async ({ url, includePdf, token }) => ({ data: await window.axoContent.read(url, token),
            pdfs: includePdf && location.href === url ? window.axoContent.pdfTargets(document) : undefined }),
          args: [{ url: tab.url, includePdf: native, token:handoff?.token ?? null }],
        })
      } catch (error) {
        // Without access to the site, the tab is readable only after the user clicks AXO on it (activeTab).
        const origin = await missingAccess(tab.url)
        throw origin ? noAccess(origin) : error
      }
      signal.throwIfAborted()
      const current = await chrome.tabs.get(tabId)
      if (injection?.result?.data?.url && current.url === tab.url && !current.pendingUrl) {
        return { documentId: injection.documentId, data: injection.result.data, pdfs: injection.result.pdfs, capturedAt: Date.now(), access: [access] }
      }
      throw new PageError('The page changed while it was being read.')
    }
    await new Promise((resolve) => setTimeout(resolve, 150))
  }
}

/** @param {{kind: 'tab', tabId: number} | {kind: 'url', url: string}} source @param {AbortSignal} signal @param {number | undefined} windowId @param {ReturnType<typeof takeXray>} [handoff] */
async function readSource(source, signal, windowId, native = false, handoff) {
  signal.throwIfAborted()
  if (source.kind === 'tab') {
    if (temporaryTabs.has(source.tabId)) throw new PageError('This tab is unavailable.')
    return readTab(source.tabId, signal, native, false, handoff)
  }
  // A page opened from an address can only be read with access to its site; delivery checks that this
  // access was not removed while the page loaded.
  const started = await accessState(source.url)
  if (!started.granted) throw noAccess(started.origin ?? source.url)

  const tab = await chrome.tabs.create({ active: false, url: 'about:blank', windowId })
  if (tab.id === undefined) throw new PageError('Chrome could not open the URL.')
  const tabId = tab.id
  temporaryTabs.add(tabId)

  let closing
  function close() {
    closing ??= chrome.tabs.remove(tabId).catch(() => {
      // Chrome may already have closed the tab.
    }).finally(() => temporaryTabs.delete(tabId))
    return closing
  }

  function cancel() {
    void close()
  }

  signal.addEventListener('abort', cancel, { once: true })
  try {
    signal.throwIfAborted()
    await chrome.tabs.update(tabId, { url: source.url })
    const read = await readTab(tabId, signal, native, true)
    return { ...read, access: [started, ...read.access] }
  } finally {
    signal.removeEventListener('abort', cancel)
    await close()
  }
}

// The hosted preview connects from its web origin; the packaged app from this extension.
chrome.runtime.onMessageExternal.addListener((message, sender, reply) => {
  if (isAppSender(sender) && isHello(message)) reply(hello)
})
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (!isNativeAppSender(sender)) return
  if (isHello(message)) reply(hello)
  if (sender.tab && message?.type === 'AXO_SETTINGS_ACCESS') {
    settingsAccess(message.origins, message.persistent, message.edit === true).then(reply, () => reply(false))
    return true
  }
})
chrome.runtime.onConnectExternal.addListener((port) => {
  if (port.name !== PORT_NAME || !isAppSender(port.sender)) port.disconnect()
  else serve(port)
})
chrome.runtime.onConnect.addListener((port) => {
  if (port.name === 'axo-xray-panel' && isNativeAppSender(port.sender) && !port.sender?.tab) return
  if (port.name !== PORT_NAME || !isNativeAppSender(port.sender)) port.disconnect()
  else serve(port)
})

/** @param {chrome.runtime.Port} port */
function serve(port) {
  attachColorPicker(port)

  let connected = true
  let listTimer = 0
  let listRevision = 0
  /** @type {AbortController | undefined} */
  let analysis
  /** @type {{kind: 'tab', tabId: number} | {kind: 'url', url: string} | undefined} */
  let selectedSource
  const cancelScreenshot = attachScreenshots(port, () => selectedSource, temporaryTabs)
  /** @type {{tabId: number, documentId: string} | undefined} */
  let responsive
  const cancelResponsive = attachResponsive(port, () => responsive, temporaryTabs)
  function forgetDocument() {
    responsive = undefined
    cancelResponsive()
  }
  const unwatchAccess = watchAccess((grants) => send({ type: 'AXO_ACCESS', grants }))
  const unwatchRemoval = onAccessRemoved((patterns) => {
    forgetDocument()
    if (!patterns.some((pattern) => patternCovers(pattern, siteOrigin + '/'))) return
    siteFetches.abort()
    siteFetches = new AbortController()
  })
  /** @type {{ id: string, urls: string[], controller: AbortController, pending: number } | undefined} */
  let images
  /** Site search fetches share one controller so the app can stop a running collection. */
  let siteFetches = new AbortController()

  function clearImages() {
    images?.controller.abort()
    images = undefined
  }

  /** @param {import('./protocol.js').BridgeMessage} message */
  function send(message) {
    if (!connected) return
    try {
      port.postMessage(message)
    } catch {
      // The app may have closed before delivery.
    }
  }

  function scheduleList() {
    const revision = ++listRevision
    clearTimeout(listTimer)
    listTimer = setTimeout(async () => {
      try {
        const tabs = await chrome.tabs.query({})
        if (revision === listRevision) {
          send({ type: 'AXO_TABS', tabs: tabs.map(tab => availableTab(tab, isNativeAppSender(port.sender))).filter((tab) => tab !== undefined) })
        }
      } catch {
        if (revision === listRevision) send({ type: 'AXO_TABS', tabs: [] })
      }
    }, 75)
  }

  /** @param {number} tabId @param {{url?: string, status?: string, title?: string}} change */
  function onTabUpdated(tabId, change) {
    if (temporaryTabs.has(tabId)) return
    if (change.url !== undefined || change.status === 'loading') {
      if (responsive?.tabId === tabId) forgetDocument()
      send({ type: 'AXO_TAB_CHANGED', tabId, reload: change.url === undefined })
    }
    if (change.url !== undefined || change.title !== undefined || change.status === 'complete') scheduleList()
  }

  /** @param {number} tabId */
  function onTabRemoved(tabId) {
    if (temporaryTabs.has(tabId)) return
    send({ type: 'AXO_TAB_CHANGED', tabId })
    scheduleList()
  }

  chrome.tabs.onAttached.addListener(scheduleList)
  chrome.tabs.onCreated.addListener(scheduleList)
  chrome.tabs.onUpdated.addListener(onTabUpdated)
  chrome.tabs.onRemoved.addListener(onTabRemoved)
  port.onDisconnect.addListener(() => {
    connected = false
    clearTimeout(listTimer)
    analysis?.abort()
    clearImages()
    siteFetches.abort()
    unwatchAccess()
    unwatchRemoval()
    chrome.tabs.onAttached.removeListener(scheduleList)
    chrome.tabs.onCreated.removeListener(scheduleList)
    chrome.tabs.onUpdated.removeListener(onTabUpdated)
    chrome.tabs.onRemoved.removeListener(onTabRemoved)
  })
  scheduleList()

  port.onMessage.addListener((/** @type {unknown} */ received) => {
    const message = parseAppMessage(received)
    if (!message) return
    if (message.type === 'AXO_IMAGE') {
      const snapshot = images
      const { id, index, mode } = message
      const url = snapshot && index >= 0 ? snapshot.urls[index] : undefined
      if (!snapshot || snapshot.id !== message.capture || !url || snapshot.pending >= 8) {
        send({ type: 'AXO_IMAGE_RESULT', id, error: 'Obrázek není dostupný.' })
        return
      }
      snapshot.pending++
      accessState(url).then((start) => start.blocked
        ? send({ type: 'AXO_IMAGE_RESULT', id, error: 'Obrázek se nepodařilo načíst.', access: start.origin })
        : readImage(url, mode, snapshot.controller.signal).then(
        async (image) => {
          // Access removed while the image loaded (also when granted again since): the file is not delivered.
          const access = await accessLost(start)
          send(access ? { type: 'AXO_IMAGE_RESULT', id, error: 'Obrázek se nepodařilo načíst.', access } : { type: 'AXO_IMAGE_RESULT', id, image })
        },
        async () => {
          // Images from a site without access only load when the site allows other origins (CORS).
          const access = await missingAccess(url)
          send({ type: 'AXO_IMAGE_RESULT', id, error: 'Obrázek se nepodařilo načíst.', ...(access ? { access } : {}) })
        },
      )).finally(() => { snapshot.pending-- })
      return
    }

    if (message.type === 'AXO_SITE_FETCH') {
      const { id, url } = message
      const signal = siteFetches.signal
      // Site search reads www.o2.cz from the service worker, which needs access to the site. Access removed
      // while a page loads stops the collection (onAccessRemoved) and is reported instead of the page.
      const noSiteAccess = async () => {
        const access = await missingAccess(url)
        if (access !== siteOrigin) return false
        send({ type: 'AXO_SITE_RESULT', id, error: `AXO nemá přístup k webu ${new URL(access).host}.`, kind: 'access', access })
        return true
      }
      void noSiteAccess().then((blocked) => blocked ? undefined : fetchSitePage(url, signal).then(
        async (page) => { if (!(await noSiteAccess())) send({ type: 'AXO_SITE_RESULT', id, page }) },
        async (failure) => {
          if (await noSiteAccess()) return
          send({
            type: 'AXO_SITE_RESULT', id,
            error: failure instanceof SiteError ? failure.message : 'Sběr byl zastaven.',
            kind: failure instanceof SiteError ? failure.kind : 'stopped',
            status: failure instanceof SiteError ? failure.status : undefined,
          })
        },
      ))
      return
    }
    if (message.type === 'AXO_ACCESS_REQUEST') {
      const { id, origins } = message
      requestAccess(origins).then((granted) => send({ type: 'AXO_ACCESS_RESULT', id, granted }),
        () => send({ type: 'AXO_ACCESS_RESULT', id, granted: false }))
      return
    }
    if (message.type === 'AXO_ACCESS_REVOKE') {
      void revokeAccess(message.pattern)
      return
    }
    if (message.type === 'AXO_SITE_CANCEL') {
      siteFetches.abort()
      siteFetches = new AbortController()
      return
    }

    if (message.type === 'AXO_SYNC') {
      scheduleList()
      return
    }
    if (message.type === 'AXO_CANCEL') {
      analysis?.abort()
      forgetDocument()
      selectedSource = undefined
      cancelScreenshot()
      clearImages()
      return
    }

    if (message.type !== 'AXO_METADATA' && message.type !== 'AXO_SELECT_SOURCE') return
    if (message.type === 'AXO_SELECT_SOURCE' && !isNativeAppSender(port.sender)) return
    const { source } = message
    if (source.kind === 'url' && !pageUrl(source.url)) return

    analysis?.abort()
    if (JSON.stringify(selectedSource) !== JSON.stringify(source)) cancelScreenshot()
    forgetDocument()
    selectedSource = source
    clearImages()
    if (message.type === 'AXO_SELECT_SOURCE') return
    const controller = new AbortController()
    analysis = controller
    const { signal } = controller
    const id = message.id
    const timer = setTimeout(() => {
      if (signal.aborted) return
      send({ type: 'AXO_RESULT', id, result: { error: 'The page took too long to load.' } })
      controller.abort()
    }, 15000)
    signal.addEventListener('abort', () => clearTimeout(timer), { once: true })

    readSource(source, signal, port.sender?.tab?.windowId, isNativeAppSender(port.sender), takeXray(port.sender?.documentId)).then(
      async ({ access: start, documentId, ...result }) => {
        // Access removed during the read (also when granted again since): the page is not delivered.
        let access
        for (const state of start) access ??= await accessLost(state)
        if (signal.aborted) return
        if (access) {
          send({ type: 'AXO_RESULT', id, result: { error: noAccess(access).message, access } })
          return
        }
        if (source.kind === 'tab' && port.sender?.tab && isNativeAppSender(port.sender) && documentId && start[0].granted) {
          responsive = { tabId: source.tabId, documentId }
        }
        images = {
          id: crypto.randomUUID(),
          urls: result.data.images.map(({ url }) => url),
          controller: new AbortController(),
          pending: 0,
        }
        send({ type: 'AXO_RESULT', id, result: { ...result, imageCapture: images.id } })
      },
      (failure) => {
        if (!signal.aborted) {
          const error = failure instanceof PageError ? failure.message : 'Chrome could not read this page.'
          const access = failure instanceof PageError ? failure.access : undefined
          send({ type: 'AXO_RESULT', id, result: access ? { error, access } : { error } })
        }
      },
    ).finally(() => {
      clearTimeout(timer)
      if (analysis === controller) analysis = undefined
    })
  })
}

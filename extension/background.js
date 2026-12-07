import { attachColorPicker } from './colorPicker.js'
import { collectMetadata } from './collect.js'
import { attachScreenshots, grantScreenshot } from './screenshots.js'
import { readImage } from './webImages.js'
import { fetchSitePage, SiteError } from './sitePages.js'

const appUrl = new URL('https://iriskax.github.io/AXO-App/')
const protocol = 2
const version = chrome.runtime.getManifest().version
let pendingOpen = Promise.resolve()
const temporaryTabs = new Set()

/** @param {string | undefined} value */
function isAppPage(value) {
  try {
    if (!value) return false
    const url = new URL(value)
    return url.origin === appUrl.origin &&
      (url.pathname === appUrl.pathname || url.pathname === appUrl.pathname + 'index.html')
  } catch {
    return false
  }
}

function openApp() {
  pendingOpen = pendingOpen.catch(() => {}).then(async () => {
    const tabs = await chrome.tabs.query({ url: `${appUrl.origin}/*` })
    for (const tab of tabs) {
      if (tab.id === undefined || !isAppPage(tab.pendingUrl || tab.url)) continue
      try {
        await chrome.tabs.update(tab.id, { active: true })
        await chrome.windows.update(tab.windowId, { focused: true })
        return
      } catch {
        // The tab or window may have closed during activation.
      }
    }
    await chrome.tabs.create({ url: appUrl.href })
  })
  return pendingOpen
}

chrome.action.onClicked.addListener((tab) => {
  if (grantScreenshot(tab)) return
  void openApp().catch(() => console.error('AXO Web could not be opened.'))
})

/** @param {unknown} value */
function pageUrl(value) {
  if (typeof value !== 'string' || value.length > 8192) return
  try {
    const url = new URL(value)
    if ((url.protocol === 'https:' || url.protocol === 'http:') &&
        !url.username && !url.password && !isAppPage(url.href)) return url
  } catch {
    // Invalid addresses are ineligible.
  }
}

/** @param {chrome.runtime.MessageSender | undefined} sender */
function isAppSender(sender) {
  return sender?.frameId === 0 && !sender.tab?.incognito && sender.origin === appUrl.origin && isAppPage(sender.url)
}

/** @param {chrome.tabs.Tab} tab */
function availableTab(tab) {
  if (tab.id === undefined || tab.incognito || temporaryTabs.has(tab.id)) return
  const url = pageUrl(tab.pendingUrl || tab.url)
  if (!url) return
  url.search = ''
  url.hash = ''
  return { id: tab.id, title: tab.title?.slice(0, 512) ?? '', url: url.href }
}

class PageError extends Error {}

/** @param {number} tabId @param {AbortSignal} signal */
async function readTab(tabId, signal, waitForNavigation = false) {
  for (;;) {
    signal.throwIfAborted()
    const tab = await chrome.tabs.get(tabId)
    if (tab.incognito) throw new PageError('This tab is unavailable.')
    if (tab.status === 'complete' && !tab.pendingUrl && !(waitForNavigation && tab.url === 'about:blank')) {
      if (!tab.url || !pageUrl(tab.url)) throw new PageError('This page cannot be analyzed.')
      const [injection] = await chrome.scripting.executeScript({
        target: { tabId },
        func: collectMetadata,
        args: [tab.url],
      })
      signal.throwIfAborted()
      const current = await chrome.tabs.get(tabId)
      if (injection?.result?.url && current.url === tab.url && !current.pendingUrl) {
        return { data: injection.result, capturedAt: Date.now() }
      }
      throw new PageError('The page changed while it was being read.')
    }
    await new Promise((resolve) => setTimeout(resolve, 150))
  }
}

/** @param {{kind: 'tab', tabId: number} | {kind: 'url', url: string}} source @param {AbortSignal} signal @param {number | undefined} windowId */
async function readSource(source, signal, windowId) {
  signal.throwIfAborted()
  if (source.kind === 'tab') {
    if (temporaryTabs.has(source.tabId)) throw new PageError('This tab is unavailable.')
    return readTab(source.tabId, signal)
  }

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
    return await readTab(tabId, signal, true)
  } finally {
    signal.removeEventListener('abort', cancel)
    await close()
  }
}

chrome.runtime.onMessageExternal.addListener((message, sender, reply) => {
  if (isAppSender(sender) && message?.type === 'AXO_HELLO' && Object.keys(message).length === 1) {
    reply({ protocol, version })
  }
})

chrome.runtime.onConnectExternal.addListener((port) => {
  if (port.name !== 'AXO_DATA_V2' || !isAppSender(port.sender)) {
    port.disconnect()
    return
  }

  attachColorPicker(port)

  let connected = true
  let listTimer = 0
  let listRevision = 0
  /** @type {AbortController | undefined} */
  let analysis
  /** @type {{kind: 'tab', tabId: number} | {kind: 'url', url: string} | undefined} */
  let selectedSource
  const cancelScreenshot = attachScreenshots(port, () => selectedSource, temporaryTabs)
  /** @type {{ id: string, urls: string[], controller: AbortController, pending: number } | undefined} */
  let images
  /** Site search fetches share one controller so the app can stop a running collection. */
  let siteFetches = new AbortController()

  function clearImages() {
    images?.controller.abort()
    images = undefined
  }

  /** @param {object} message */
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
          send({ type: 'AXO_TABS', tabs: tabs.map(availableTab).filter(Boolean) })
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
      send({ type: 'AXO_TAB_CHANGED', tabId })
    }
    if (change.url !== undefined || change.title !== undefined || change.status === 'complete') scheduleList()
  }

  /** @param {number} tabId */
  function onTabRemoved(tabId) {
    if (temporaryTabs.has(tabId)) return
    send({ type: 'AXO_TAB_CHANGED', tabId })
    scheduleList()
  }

  chrome.tabs.onCreated.addListener(scheduleList)
  chrome.tabs.onUpdated.addListener(onTabUpdated)
  chrome.tabs.onRemoved.addListener(onTabRemoved)
  port.onDisconnect.addListener(() => {
    connected = false
    clearTimeout(listTimer)
    analysis?.abort()
    clearImages()
    siteFetches.abort()
    chrome.tabs.onCreated.removeListener(scheduleList)
    chrome.tabs.onUpdated.removeListener(onTabUpdated)
    chrome.tabs.onRemoved.removeListener(onTabRemoved)
  })
  scheduleList()

  port.onMessage.addListener((message) => {
    if (!message || typeof message !== 'object' || Array.isArray(message)) return
    if (message.type === 'AXO_IMAGE' && Object.keys(message).length === 5 &&
        Number.isSafeInteger(message.id) && message.id > 0) {
      const snapshot = images
      const { id, index, mode } = message
      const url = snapshot && Number.isSafeInteger(index) && index >= 0 ? snapshot.urls[index] : undefined
      if (!snapshot || snapshot.id !== message.capture || !url || snapshot.pending >= 8 ||
          (mode !== 'metadata' && mode !== 'file')) {
        send({ type: 'AXO_IMAGE_RESULT', id, error: 'Obrázek není dostupný.' })
        return
      }
      snapshot.pending++
      readImage(url, mode, snapshot.controller.signal).then(
        (image) => send({ type: 'AXO_IMAGE_RESULT', id, image }),
        () => send({ type: 'AXO_IMAGE_RESULT', id, error: 'Obrázek se nepodařilo načíst.' }),
      ).finally(() => { snapshot.pending-- })
      return
    }

    if (message.type === 'AXO_SITE_FETCH' && Object.keys(message).length === 3 &&
        Number.isSafeInteger(message.id) && message.id > 0 && typeof message.url === 'string') {
      const { id } = message
      fetchSitePage(message.url, siteFetches.signal).then(
        (page) => send({ type: 'AXO_SITE_RESULT', id, page }),
        (failure) => send({
          type: 'AXO_SITE_RESULT', id,
          error: failure instanceof SiteError ? failure.message : 'Sběr byl zastaven.',
          kind: failure instanceof SiteError ? failure.kind : 'stopped',
          status: failure instanceof SiteError ? failure.status : undefined,
        }),
      )
      return
    }
    if (message.type === 'AXO_SITE_CANCEL' && Object.keys(message).length === 1) {
      siteFetches.abort()
      siteFetches = new AbortController()
      return
    }

    if (message.type === 'AXO_SYNC' && Object.keys(message).length === 1) {
      scheduleList()
      return
    }
    if (message.type === 'AXO_CANCEL' && Object.keys(message).length === 1) {
      analysis?.abort()
      selectedSource = undefined
      cancelScreenshot()
      clearImages()
      return
    }

    if (message.type !== 'AXO_METADATA' || Object.keys(message).length !== 3 ||
        !Number.isSafeInteger(message.id) || message.id < 1) return
    const source = message.source
    if (!source || typeof source !== 'object' || Array.isArray(source) || Object.keys(source).length !== 2) return
    const validTab = source.kind === 'tab' && Number.isSafeInteger(source.tabId) && source.tabId >= 0
    const validUrl = source.kind === 'url' && pageUrl(source.url)
    if (!validTab && !validUrl) return

    analysis?.abort()
    if (JSON.stringify(selectedSource) !== JSON.stringify(source)) cancelScreenshot()
    selectedSource = source
    clearImages()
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

    readSource(source, signal, port.sender?.tab?.windowId).then(
      (result) => {
        if (signal.aborted) return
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
          send({ type: 'AXO_RESULT', id, result: { error } })
        }
      },
    ).finally(() => {
      clearTimeout(timer)
      if (analysis === controller) analysis = undefined
    })
  })
})

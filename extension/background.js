import { collectMetadata } from './collect.js'

const appUrl = new URL('https://iriskax.github.io/AXO-App/')
const protocol = 1
const version = chrome.runtime.getManifest().version
const menuId = 'axo-collect-metadata'
let pendingOpen = Promise.resolve()
let pendingCapture = Promise.resolve()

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

chrome.action.onClicked.addListener(() => {
  void openApp().catch(() => console.error('AXO Web could not be opened.'))
})

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: menuId,
      title: 'Collect page metadata for AXO',
      contexts: ['page'],
      documentUrlPatterns: ['http://*/*', 'https://*/*'],
    })
  })
})

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== menuId || info.frameId || tab?.id === undefined) return
  const tabId = tab.id

  pendingCapture = pendingCapture.catch(() => {}).then(async () => {
    /** @type {{ error: string } | { data: NonNullable<ReturnType<typeof collectMetadata>>; capturedAt: number }} */
    let capture = { error: 'Chrome could not read this page. Reload it and try again.' }
    try {
      // The comparison happens in Chrome. It prevents saving data after the tab navigates.
      const current = await chrome.tabs.get(tabId)
      if (info.pageUrl && current.url === info.pageUrl && !current.pendingUrl && !isAppPage(current.url)) {
        const [injection] = await chrome.scripting.executeScript({
          target: { tabId },
          func: collectMetadata,
          args: [info.pageUrl],
        })
        const live = await chrome.tabs.get(tabId)
        if (injection?.result?.url && live.url === info.pageUrl && !live.pendingUrl) {
          capture = { data: injection.result, capturedAt: Date.now() }
        }
      }
    } catch {
      // Restricted pages and revoked activeTab grants are reported in AXO.
    }
    await chrome.storage.session.set({ capture })
    await openApp()
  })
  void pendingCapture.catch(() => console.error('AXO could not complete the capture.'))
})

chrome.runtime.onMessageExternal.addListener((message, sender, reply) => {
  if (sender.frameId !== 0 || sender.origin !== appUrl.origin || !isAppPage(sender.url)) return
  if (!message || typeof message !== 'object' || Array.isArray(message)) return

  if (message.type === 'AXO_HELLO' && Object.keys(message).length === 1) {
    reply({ protocol, version })
    return
  }

  if (message.type !== 'AXO_READ_CAPTURE' || message.protocol !== protocol ||
      Object.keys(message).length !== 2) return

  chrome.storage.session.get('capture').then(
    ({ capture }) => reply({ protocol, capture: capture ?? null }),
    () => reply({ protocol, capture: { error: 'Chrome could not load the latest capture.' } }),
  )
  return true
})

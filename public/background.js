const appUrl = chrome.runtime.getURL('index.html')
let pendingOpen = Promise.resolve()

async function openApp() {
  const contexts = await chrome.runtime.getContexts({
    contextTypes: ['TAB'],
    documentUrls: [appUrl],
  })

  for (const { tabId, windowId } of contexts) {
    try {
      await chrome.tabs.update(tabId, { active: true })
      await chrome.windows.update(windowId, { focused: true })
      return
    } catch {
      // The tab or window may have closed after context discovery.
    }
  }

  const tab = await chrome.tabs.create({ url: appUrl })
  if (tab.id !== undefined && tab.status !== 'complete') {
    await waitForTab(tab.id)
  }
}

/** @param {number} tabId */
function waitForTab(tabId) {
  return new Promise((resolve) => {
    function finish() {
      chrome.tabs.onUpdated.removeListener(onUpdated)
      chrome.tabs.onRemoved.removeListener(onRemoved)
      clearTimeout(timeout)
      resolve(undefined)
    }

    /** @param {number} id @param {chrome.tabs.OnUpdatedInfo} change */
    function onUpdated(id, change) {
      if (id === tabId && change.status === 'complete') finish()
    }

    /** @param {number} id */
    function onRemoved(id) {
      if (id === tabId) finish()
    }

    const timeout = setTimeout(finish, 2000)
    chrome.tabs.onUpdated.addListener(onUpdated)
    chrome.tabs.onRemoved.addListener(onRemoved)
    void chrome.tabs.get(tabId).then((tab) => {
      if (tab.status === 'complete') finish()
    }, finish)
  })
}

chrome.action.onClicked.addListener(() => {
  pendingOpen = pendingOpen.then(openApp).catch((error) => {
    console.error('AXO could not open its workspace.', error)
  })
})

const appUrl = new URL('https://axo-app-ashy.vercel.app/')
let pendingOpen = Promise.resolve()

async function openApp() {
  // The host permission exposes AXO URLs without granting access to all tab URLs.
  const tabs = await chrome.tabs.query({})
  for (const tab of tabs) {
    const url = tab.pendingUrl || tab.url
    if (tab.id === undefined || !url?.startsWith(appUrl.origin + '/')) continue

    try {
      await chrome.tabs.update(tab.id, { active: true })
      await chrome.windows.update(tab.windowId, { focused: true })
      return
    } catch {
      // The tab or its window may have closed since the query.
    }
  }

  await chrome.tabs.create({ url: appUrl.href })
}

chrome.action.onClicked.addListener(() => {
  pendingOpen = pendingOpen.then(openApp).catch((error) => {
    console.error('AXO could not open its workspace.', error)
  })
})

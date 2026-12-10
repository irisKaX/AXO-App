/** A tab-specific panel has its own document and no window-wide fallback.
 * @param {number} tabId */
export async function openTabPanel(tabId) {
  // Dispatch both API calls in order during the originating user gesture.
  await Promise.all([
    chrome.sidePanel.setOptions({ tabId, path: 'app/panel.html?tab=' + tabId, enabled: true }),
    chrome.sidePanel.open({ tabId }),
  ])
}

/** Only a packaged panel bound to a concrete Chrome tab. @param {string | undefined} url */
export function panelTabId(url) {
  const prefix = chrome.runtime.getURL('app/panel.html') + '?tab='
  if (!url?.startsWith(prefix)) return
  const value = url.slice(prefix.length)
  if (/^[0-9]+$/.test(value) && Number.isSafeInteger(Number(value))) return Number(value)
}

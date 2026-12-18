// The user's decision about web access. Chrome's permission dialog follows a click on Allow; Data Bridge
// keeps the record of access for this session (siteAccess.js).
export {} // A module, so that it can wait for Chrome at the top level.

const request = location.hash.slice(1)
const status = /** @type {HTMLElement} */ (document.getElementById('status'))
const hosts = /** @type {HTMLElement} */ (document.getElementById('hosts'))
const buttons = /** @type {HTMLButtonElement[]} */ (Array.from(document.querySelectorAll('button[data-choice]')))

/** @type {{ patterns: string[] } | undefined} */
const details = await chrome.runtime.sendMessage({ type: 'AXO_ACCESS_PENDING', request }).catch(() => undefined)
const patterns = Array.isArray(details?.patterns) ? details.patterns : []

if (!patterns.length) {
  status.textContent = 'Žádost už není platná. Okno můžete zavřít.'
} else {
  status.textContent = 'Domény:'
  for (const pattern of patterns) {
    const item = document.createElement('li')
    item.textContent = pattern.replace(/\/\*$/, '')
    hosts.append(item)
  }
  for (const button of buttons) button.disabled = false
}

for (const button of buttons) {
  button.addEventListener('click', async () => {
    for (const other of buttons) other.disabled = true
    const choice = button.dataset.choice
    let allowed = false
    // Data Bridge records the choice first, so that access for this session ends with the session
    // even when this page closes during Chrome's dialog.
    if (choice !== 'deny' && await chrome.runtime.sendMessage({ type: 'AXO_ACCESS_CHOICE', request, persistent: choice === 'persistent' })
      .catch(() => false) === true) {
      allowed = await chrome.permissions.request({ origins: patterns }).catch(() => false)
    }
    status.textContent = allowed ? 'Přístup povolen.' : 'Přístup nebyl povolen.'
    await chrome.runtime.sendMessage({ type: 'AXO_ACCESS_DECIDED', request, granted: allowed }).catch(() => {})
    window.close()
  })
}

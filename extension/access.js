// The user's decision about web access. Chrome's permission dialog follows a click on Allow; access for
// this session is recorded so that Data Bridge removes it when the browser starts again.
export {} // A module, so that it can wait for Chrome at the top level.

const request = location.hash.slice(1)
const status = /** @type {HTMLElement} */ (document.getElementById('status'))
const hosts = /** @type {HTMLElement} */ (document.getElementById('hosts'))
const buttons = /** @type {HTMLButtonElement[]} */ (Array.from(document.querySelectorAll('button[data-choice]')))
const sessionKey = 'sessionAccess'

/** @type {{ patterns: string[] } | undefined} */
const details = await chrome.runtime.sendMessage({ type: 'AXO_ACCESS_PENDING', request }).catch(() => undefined)
const patterns = Array.isArray(details?.patterns) ? details.patterns : []
// Access that already exists keeps its kind; choosing "this session" never shortens it.
const { origins: granted = [] } = await chrome.permissions.getAll()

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

/** @param {(session: string[]) => string[]} change */
async function updateSession(change) {
  const { [sessionKey]: stored } = await chrome.storage.local.get(sessionKey)
  await chrome.storage.local.set({ [sessionKey]: change(Array.isArray(stored) ? stored : []) })
}

for (const button of buttons) {
  button.addEventListener('click', async () => {
    for (const other of buttons) other.disabled = true
    const choice = button.dataset.choice
    let allowed = false
    if (choice !== 'deny') {
      // Called directly in the click so that Chrome sees the user's gesture.
      allowed = await chrome.permissions.request({ origins: patterns }).catch(() => false)
      if (allowed && choice === 'persistent') {
        await updateSession((session) => session.filter((pattern) => !patterns.includes(pattern)))
      } else if (allowed) {
        const added = patterns.filter((pattern) => !granted.includes(pattern))
        await updateSession((session) => Array.from(new Set([...session, ...added])))
      }
    }
    status.textContent = allowed ? 'Přístup povolen.' : 'Přístup nebyl povolen.'
    await chrome.runtime.sendMessage({ type: 'AXO_ACCESS_DECIDED', request }).catch(() => {})
    window.close()
  })
}

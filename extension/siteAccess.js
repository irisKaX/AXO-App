// Web access on demand. Data Bridge starts without access to any website (optional_host_permissions).
// AXO asks for an origin when a tool needs it; the user decides on the extension's own page
// (access.html) and confirms in Chrome's permission dialog. Access granted "for this session" is
// removed when the browser starts again; persistent access stays until the user removes it in AXO
// or in Chrome's extension settings.
import { originPattern, webOrigin } from './protocol.js'

const sessionKey = 'sessionAccess'
const accessPage = 'access.html'

/** @type {Set<(grants: import('./protocol.js').AccessGrant[]) => void>} */
const listeners = new Set()
/** @type {Map<string, { patterns: string[], windowId?: number, resolve: (granted: boolean) => void }>} */
const pending = new Map()

/** @param {string} pattern */
const webPattern = (pattern) => /^(\*|https?):\/\//.test(pattern)

/** @returns {Promise<string[]>} */
async function sessionPatterns() {
  const { [sessionKey]: stored } = await chrome.storage.local.get(sessionKey)
  return Array.isArray(stored) ? stored.filter((value) => typeof value === 'string') : []
}

/** @returns {Promise<import('./protocol.js').AccessGrant[]>} */
export async function accessGrants() {
  const [{ origins = [] }, session] = await Promise.all([chrome.permissions.getAll(), sessionPatterns()])
  return origins.filter(webPattern).sort().map((pattern) => ({ pattern, persistent: !session.includes(pattern) }))
}

async function broadcast() {
  const grants = await accessGrants().catch(() => [])
  for (const listener of listeners) listener(grants)
}

/** Calls the listener with the current grants now and after every change. @param {(grants: import('./protocol.js').AccessGrant[]) => void} listener */
export function watchAccess(listener) {
  listeners.add(listener)
  void accessGrants().then(listener, () => listener([]))
  return () => { listeners.delete(listener) }
}

/** Whether Data Bridge may read the address without the user's click on the tab. @param {string | undefined} address */
export async function hasAccess(address) {
  const origin = webOrigin(address)
  if (!origin) return false
  return chrome.permissions.contains({ origins: [originPattern(origin)] }).catch(() => false)
}

/** The origin to ask for when access to the address is missing, otherwise undefined. @param {string | undefined} address */
export async function missingAccess(address) {
  const origin = webOrigin(address)
  return origin && !(await hasAccess(origin)) ? origin : undefined
}

/**
 * Opens the extension's access page for the origins. Resolves true once all of them are granted,
 * false when the user declines or closes the page.
 * @param {string[]} origins
 */
export async function requestAccess(origins) {
  const patterns = Array.from(new Set(origins.map(originPattern)))
  if (await chrome.permissions.contains({ origins: patterns }).catch(() => false)) return true
  // One decision at a time: a newer request replaces an open one.
  for (const id of pending.keys()) finish(id, false)
  const id = crypto.randomUUID()
  return new Promise((resolve) => {
    pending.set(id, { patterns, resolve })
    chrome.windows.create({ url: `${accessPage}#${id}`, type: 'popup', width: 480, height: 460, focused: true }).then(
      (window) => {
        const request = pending.get(id)
        if (request) request.windowId = window?.id
        else if (window?.id !== undefined) void chrome.windows.remove(window.id).catch(() => {})
      },
      () => finish(id, false),
    )
  })
}

/** @param {string} id @param {boolean} granted */
function finish(id, granted) {
  const request = pending.get(id)
  if (!request) return
  pending.delete(id)
  if (request.windowId !== undefined) void chrome.windows.remove(request.windowId).catch(() => {})
  request.resolve(granted)
}

/** Removes access; persistent and session access alike. @param {string} pattern */
export async function revokeAccess(pattern) {
  if (!webPattern(pattern)) return
  await chrome.permissions.remove({ origins: [pattern] }).catch(() => false)
}

/** @param {chrome.runtime.MessageSender} sender */
function fromAccessPage(sender) {
  if (sender.id !== chrome.runtime.id || !sender.url) return false
  const url = new URL(sender.url)
  return url.origin === location.origin && url.pathname === '/' + accessPage
}

// The access page asks which origins its request covers and reports when the user has decided.
// Granted access is read back from Chrome, never taken from the message.
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (!message || typeof message !== 'object' || !fromAccessPage(sender)) return
  const request = typeof message.request === 'string' ? pending.get(message.request) : undefined
  if (message.type === 'AXO_ACCESS_PENDING') {
    reply(request ? { patterns: request.patterns } : undefined)
    return
  }
  if (message.type === 'AXO_ACCESS_DECIDED' && request) {
    void chrome.permissions.contains({ origins: request.patterns }).catch(() => false)
      .then((granted) => finish(message.request, granted))
  }
})

chrome.windows.onRemoved.addListener((windowId) => {
  for (const [id, request] of pending) if (request.windowId === windowId) finish(id, false)
})

chrome.permissions.onAdded.addListener(() => { void broadcast() })
chrome.permissions.onRemoved.addListener(({ origins = [] }) => {
  void sessionPatterns().then(async (session) => {
    const kept = session.filter((pattern) => !origins.includes(pattern))
    if (kept.length !== session.length) await chrome.storage.local.set({ [sessionKey]: kept })
  }).finally(broadcast)
})
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && sessionKey in changes) void broadcast()
})

// storage.session is empty in a new browser session (and after the extension reloads or updates):
// access granted only for the previous session ends here.
void chrome.storage.session.get('accessSession').then(async ({ accessSession }) => {
  if (accessSession) return
  const session = await sessionPatterns()
  if (session.length) await chrome.permissions.remove({ origins: session }).catch(() => false)
  await chrome.storage.local.set({ [sessionKey]: [] })
  await chrome.storage.session.set({ accessSession: true })
}).catch(() => {})

// Web access on demand. Data Bridge starts without access to any website (optional_host_permissions).
// AXO asks for an origin when a tool needs it; the user decides on the extension's own page
// (access.html) and confirms in Chrome's permission dialog. Access granted "for this session" is
// removed when the browser starts again; persistent access stays until the user removes it in AXO
// or in Chrome's extension settings.
//
// Bookkeeping (storage.local, changed only here and one change at a time):
// - `sessionAccess`: patterns of the current session. A choice "for this session" is written here
//   before Chrome's dialog opens, so an interrupted grant is still known and ends with the session.
//   A finished request never drops it: an older dialog for the same host may still grant (also one
//   from before a service worker restart). An entry Chrome never granted lists nothing and ends with
//   the session like the others (conservative: a later grant of that host also ends with the session).
// - `endedAccess`: patterns of an ended session that Chrome has not confirmed as removed yet. They
//   count as no access and their removal is retried whenever the service worker starts.
// storage.session.accessSession marks a running browser session (it is empty after a restart).
import { ACCESS_BATCH, originPattern, patternCovers, webOrigin } from './protocol.js'

const accessPage = 'access.html'

/** @type {Set<(grants: import('./protocol.js').AccessGrant[]) => void>} */
const listeners = new Set()
/** @type {Map<string, { patterns: string[], persistent?: boolean, windowId?: number, resolve: (granted: boolean) => void }>} */
const pending = new Map()

/** @param {string} pattern */
const webPattern = (pattern) => /^(\*|https?):\/\//.test(pattern)
/** @param {unknown} value @returns {string[]} */
const patternList = (value) => Array.isArray(value) ? value.filter((item) => typeof item === 'string') : []

let lock = Promise.resolve()
/** Runs bookkeeping changes one after another. @template T @param {() => Promise<T>} change @returns {Promise<T>} */
function locked(change) {
  const result = lock.then(change)
  lock = result.then(() => {}, () => {})
  return result
}

async function lists() {
  const { sessionAccess, endedAccess } = await chrome.storage.local.get(['sessionAccess', 'endedAccess'])
  return { session: patternList(sessionAccess), ended: patternList(endedAccess) }
}

/** @param {(current: { session: string[], ended: string[] }) => { session: string[], ended: string[] }} change */
async function updateLists(change) {
  const next = change(await lists())
  await chrome.storage.local.set({ sessionAccess: Array.from(new Set(next.session)), endedAccess: Array.from(new Set(next.ended)) })
}

async function grantedPatterns() {
  const { origins = [] } = await chrome.permissions.getAll()
  return origins.filter(webPattern)
}

/** Removes ended access and keeps every pattern Chrome still reports, for the next attempt. */
function removeEnded() {
  return locked(async () => {
    const { ended } = await lists()
    if (!ended.length) return
    for (const pattern of ended) await chrome.permissions.remove({ origins: [pattern] }).catch(() => false)
    // A failed reading keeps everything: unconfirmed access is never treated as removed.
    const remaining = await grantedPatterns().catch(() => ended)
    await updateLists(({ session, ended: current }) => ({ session, ended: current.filter((pattern) => remaining.includes(pattern)) }))
  })
}

// A new browser session (storage.session is empty) ends the access of the previous one. Until that
// transition is written and read back, every session and ended pattern counts as no access and the
// transition is tried again on the next check (fail closed: a failed write never keeps old access).
let sessionStarted = false
/** @returns {Promise<boolean>} whether the transition to the current session is verified */
function startSession() {
  if (sessionStarted) return Promise.resolve(true)
  return locked(async () => {
    if (sessionStarted) return
    const { accessSession } = await chrome.storage.session.get('accessSession')
    if (!accessSession) {
      await updateLists(({ session, ended }) => ({ session: [], ended: [...ended, ...session] }))
      if ((await lists()).session.length) throw new Error('Session access was not ended.')
      await chrome.storage.session.set({ accessSession: true })
    }
    sessionStarted = true
  }).then(() => removeEnded().catch(() => {})).then(() => true, () => sessionStarted)
}
void startSession()

/** Patterns that count as no access even while Chrome still reports them. */
async function blockedPatterns() {
  const started = await startSession()
  const { session, ended } = await lists()
  return started ? ended : [...ended, ...session]
}

/** @returns {Promise<import('./protocol.js').AccessGrant[]>} */
export async function accessGrants() {
  const blocked = await blockedPatterns()
  const [granted, { session }] = await Promise.all([grantedPatterns(), lists()])
  return granted.filter((pattern) => !blocked.includes(pattern)).sort()
    .map((pattern) => ({ pattern, persistent: !session.includes(pattern) }))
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

/** Fails closed: an unreadable state is no access. @param {string[]} patterns */
async function allGranted(patterns) {
  try {
    // Chrome is asked only after the session state is settled, never alongside a running transition.
    const blocked = await blockedPatterns()
    if (patterns.some((pattern) => blocked.includes(pattern))) return false
    return await chrome.permissions.contains({ origins: patterns })
  } catch {
    return false
  }
}

/** Whether Data Bridge may read the address without the user's click on the tab. @param {string | undefined} address */
export async function hasAccess(address) {
  const origin = webOrigin(address)
  return origin ? allGranted([originPattern(origin)]) : false
}

/** The origin to ask for when access to the address is missing, otherwise undefined. @param {string | undefined} address */
export async function missingAccess(address) {
  const origin = webOrigin(address)
  return origin && !(await hasAccess(origin)) ? origin : undefined
}

/** Removals per pattern while this service worker runs: an operation spans no restart. @type {Map<string, number>} */
const removals = new Map()

/**
 * @typedef {{ origin?: string, granted: boolean, blocked: boolean, removals: number }} AccessState
 * `blocked`: Chrome still holds the permission but AXO ended it (or cannot confirm it), so the site must
 * not be read at all, not even after the user's click on the tab.
 */

/** The access an operation starts with. @param {string | undefined} address @returns {Promise<AccessState>} */
export async function accessState(address) {
  const origin = webOrigin(address)
  if (!origin) return { origin, granted: false, blocked: false, removals: 0 }
  const pattern = originPattern(origin)
  const before = removals.get(pattern) ?? 0
  const granted = await allGranted([pattern])
  const blocked = !granted && await chrome.permissions.contains({ origins: [pattern] }).catch(() => true)
  return { origin, granted, blocked, removals: before }
}

/**
 * The origin whose data must not be delivered: access the operation used was removed (also when granted
 * again since), or the site became blocked. Undefined when delivery is allowed.
 * @param {AccessState} start
 */
export async function accessLost(start) {
  if (!start.origin) return undefined
  const now = await accessState(start.origin)
  if (now.blocked || (start.granted && (!now.granted || now.removals !== start.removals))) return start.origin
  return undefined
}

/**
 * Opens the extension's access page for the origins (single hosts, at most ACCESS_BATCH). Resolves true
 * once all of them are granted, false when the user declines or closes the page, or the request is invalid.
 * @param {string[]} origins
 */
export async function requestAccess(origins) {
  if (!origins.length || origins.length > ACCESS_BATCH || origins.some((origin) => webOrigin(origin) !== origin)) return false
  const requested = Array.from(new Set(origins.map(originPattern)))
  if (await allGranted(requested)) return true
  const granted = await accessGrants().catch(() => [])
  const patterns = requested.filter(p => !granted.some(g => patternCovers(g.pattern, p.slice(0, -1))))
  // A second tool must not replace a decision already in progress.
  if (!patterns.length) return allGranted(requested)
  for (const [other, request] of pending) {
    if (patterns.length === request.patterns.length && patterns.every(p => request.patterns.includes(p))) return false
    void finish(other, false)
  }
  const id = crypto.randomUUID()
  return new Promise((resolve) => {
    pending.set(id, { patterns, resolve })
    chrome.windows.create({ url: `${accessPage}#${id}`, type: 'popup', width: 480, height: 460, focused: true }).then(
      (window) => {
        const request = pending.get(id)
        if (request) request.windowId = window?.id
        else if (window?.id !== undefined) void chrome.windows.remove(window.id).catch(() => {})
      },
      () => void finish(id),
    )
  })
}

/**
 * Ends a request with what Chrome reports, also when the page closed before reporting the decision.
 * Session entries stay until the session ends (see the bookkeeping note above).
 * @param {string} id @param {boolean} [confirmed]
 */
async function finish(id, confirmed) {
  const request = pending.get(id)
  if (!request) return
  pending.delete(id)
  if (request.windowId !== undefined) void chrome.windows.remove(request.windowId).catch(() => {})
  const granted = confirmed !== false && await allGranted(request.patterns)
  // Never promote an interrupted, superseded or denied request, even if another
  // window has just granted the same host for this session.
  if (granted && confirmed && request.persistent) {
    await recordChoice(request.patterns, true, true).catch(() => false)
  }
  request.resolve(granted)
}

/**
 * Stage new grants as session-only until a persistent choice is confirmed by Chrome.
 * @param {string} id @param {boolean} persistent
 */
function prepare(id, persistent) {
  const request = pending.get(id)
  if (!request) return Promise.resolve(false)
  request.persistent = persistent
  return recordChoice(request.patterns, false, false)
}

/**
 * Only the trusted native Settings screen can edit an existing grant. For new grants,
 * record the exact session scope before Chrome is asked, as on access.html.
 * @param {unknown} origins @param {unknown} persistent @param {boolean} edit
 */
export async function settingsAccess(origins, persistent, edit) {
  if (!Array.isArray(origins) || !origins.length || origins.length > ACCESS_BATCH ||
      origins.some(origin => typeof origin !== 'string' || webOrigin(origin) !== origin) ||
      typeof persistent !== 'boolean' || (edit && origins.length !== 1)) return false
  return recordChoice(origins.map(originPattern), edit && persistent, edit)
}

/** @param {string[]} patterns @param {boolean} persistent @param {boolean} edit */
async function recordChoice(patterns, persistent, edit) {
  if (!await startSession()) return false
  return locked(async () => {
    const granted = await grantedPatterns()
    const { session, ended } = await lists()
    // Never un-block an expired grant. A fresh request cannot silently change
    // the lifetime of an already granted host, even in a mixed batch.
    if (patterns.some(p => ended.includes(p) || (edit && !granted.includes(p)))) return false
    const changes = patterns.filter(p => edit || !granted.includes(p))
    const next = session.filter(p => !changes.includes(p))
    if (!persistent) next.push(...changes)
    await chrome.storage.local.set({ sessionAccess: Array.from(new Set(next)) })
    return true
  })
}

/** Removes access; persistent and session access alike. @param {string} pattern */
export async function revokeAccess(pattern) {
  if (!webPattern(pattern)) return
  await chrome.permissions.remove({ origins: [pattern] }).catch(() => false)
}

/** @param {chrome.runtime.MessageSender} sender */
function fromAccessPage(sender) {
  return sender.id === chrome.runtime.id && sender.url?.split('#')[0] === chrome.runtime.getURL(accessPage)
}

// The access page asks which origins its request covers, records the choice before Chrome's dialog and
// reports when the user has decided. Granted access is read back from Chrome, never taken from a message.
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (!message || typeof message !== 'object' || !fromAccessPage(sender)) return
  const request = typeof message.request === 'string' ? pending.get(message.request) : undefined
  if (message.type === 'AXO_ACCESS_PENDING') {
    reply(request ? { patterns: request.patterns } : undefined)
    return
  }
  if (message.type === 'AXO_ACCESS_CHOICE' && request) {
    prepare(message.request, message.persistent === true).then(reply, () => reply(false))
    return true
  }
  if (message.type === 'AXO_ACCESS_DECIDED' && request) void finish(message.request, message.granted === true)
})

chrome.windows.onRemoved.addListener((windowId) => {
  for (const [id, request] of pending) if (request.windowId === windowId) void finish(id)
})

/** @type {Set<(patterns: string[]) => void>} */
const removalListeners = new Set()
/** Calls the listener with the patterns whenever access is removed. @param {(patterns: string[]) => void} listener */
export function onAccessRemoved(listener) {
  removalListeners.add(listener)
  return () => { removalListeners.delete(listener) }
}

chrome.permissions.onAdded.addListener(() => { void broadcast() })
chrome.permissions.onRemoved.addListener(({ origins = [] }) => {
  for (const pattern of origins) removals.set(pattern, (removals.get(pattern) ?? 0) + 1)
  for (const listener of removalListeners) listener(origins)
  void locked(() => updateLists(({ session, ended }) => ({
    session: session.filter((pattern) => !origins.includes(pattern)),
    ended: ended.filter((pattern) => !origins.includes(pattern)),
  }))).catch(() => {}).finally(broadcast)
})
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && ('sessionAccess' in changes || 'endedAccess' in changes)) void broadcast()
})

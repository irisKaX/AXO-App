import { macColorPickerDisabled, macColorPickerMessage } from './colorPickerPlatform.js'
import { parseAppMessage } from './protocol.js'
import { missingAccess } from './siteAccess.js'
/** @typedef {{id: string, hex: string, at: number, copied: boolean}} PickedColor */
/** @typedef {{id: string, tabId: number, url: string}} Target */
/** @typedef {{owner?: chrome.runtime.Port, windowId: number, appTabId?: number, timer: number, target?: Target, revision: number, waiting?: number}} Selection */

const ports = new Set()
/** @type {Selection | undefined} */
let selection
let saving = Promise.resolve()

/** @param {chrome.runtime.Port} port @param {import('./protocol.js').BridgeMessage} message */
function send(port, message) {
  try { port.postMessage(message) } catch { ports.delete(port) }
}

async function history() {
  const { colorHistory } = await chrome.storage.local.get('colorHistory')
  return /** @type {PickedColor[]} */ (Array.isArray(colorHistory) ? colorHistory : [])
}

/** @param {string} hex @param {boolean} copied */
function record(hex, copied) {
  const at = Date.now()
  saving = saving.catch(() => {}).then(async () => {
    const latest = [{ id: crypto.randomUUID(), hex, at, copied }, ...await history()].slice(0, 10)
    await chrome.storage.local.set({ colorHistory: latest })
    for (const port of ports) send(port, { type: 'AXO_COLOR_HISTORY', colors: latest })
  })
  return saving
}

/**
 * This function is serialized into the selected tab's isolated world.
 * @param {string} expectedUrl @param {string} id @param {'pick' | 'confirm' | 'cancel'} mode
 */
async function sampleInPage(expectedUrl, id, mode) {
  const page = /** @type {typeof globalThis & {
    axoColorPicker?: {id: string, controller: AbortController},
    EyeDropper?: new () => {open(options: {signal: AbortSignal}): Promise<{sRGBHex: string}>}
  }} */ (globalThis)
  if (mode === 'cancel') {
    if (page.axoColorPicker?.id === id) page.axoColorPicker.controller.abort()
    return null
  }
  if (location.href !== expectedUrl) return null
  if (!page.EyeDropper) return { error: 'Chrome na této stránce nepovoluje nativní pipetu.' }

  page.axoColorPicker?.controller.abort()
  const controller = new AbortController()
  page.axoColorPicker = { id, controller }
  const { signal } = controller
  const timer = setTimeout(() => controller.abort(), 25000)
  /** @param {string} hex */
  async function copy(hex) {
    let written = false
    /** @param {ClipboardEvent} event */
    function write(event) {
      event.preventDefault()
      event.stopImmediatePropagation()
      event.clipboardData?.setData('text/plain', hex)
      written = !!event.clipboardData
    }

    // clipboardWrite permits copying from the extension's isolated world even
    // on HTTP pages, where navigator.clipboard is unavailable.
    window.addEventListener('copy', write, { capture: true, once: true })
    try {
      if (document.execCommand('copy') && written) return true
    } catch {
      // The modern clipboard API may still be available.
    } finally {
      window.removeEventListener('copy', write, true)
    }
    try {
      await navigator.clipboard.writeText(hex)
      return true
    } catch {
      return false
    }
  }

  function confirm() {
    signal.throwIfAborted()
    const panel = document.createElement('div')
    panel.dataset.axoColorPicker = id
    panel.setAttribute('popover', 'manual')
    panel.style.cssText = 'position:fixed;inset:auto 16px 16px auto;margin:0;background:#fff;color:#171717;border:1px solid #ccc;border-radius:8px;padding:12px;box-shadow:0 6px 20px #0002;'
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = 'Spustit pipetu AXO'
    button.style.cssText = 'background:#171717;color:#fff;border:0;border-radius:6px;padding:8px 12px;font:14px system-ui;cursor:pointer;'
    panel.append(button)
    document.documentElement.append(panel)
    return new Promise((resolve, reject) => {
      /** @param {KeyboardEvent} event */
      function escape(event) {
        if (event.key !== 'Escape') return
        event.preventDefault()
        event.stopImmediatePropagation()
        controller.abort()
      }
      function cleanup() {
        panel.remove()
        window.removeEventListener('keydown', escape, true)
        signal.removeEventListener('abort', abort)
      }
      function abort() {
        cleanup()
        reject(signal.reason)
      }
      window.addEventListener('keydown', escape, true)
      signal.addEventListener('abort', abort, { once: true })
      button.addEventListener('click', (event) => {
        if (!event.isTrusted || signal.aborted) return
        cleanup()
        // Paint without the floating control before Chrome samples the screen.
        requestAnimationFrame(() => requestAnimationFrame(resolve))
      })
      panel.showPopover()
    })
  }

  try {
    const eyeDropper = new page.EyeDropper()
    let direct = mode === 'pick' && navigator.userActivation.isActive
    let picked
    while (!picked) {
      if (!direct) await confirm()
      signal.throwIfAborted()
      try {
        picked = await eyeDropper.open({ signal })
      } catch (error) {
        // Escape exits Chrome's picker. Leave the control available to
        // reposition the page or press Escape again to dismiss it.
        if (signal.aborted || !(error instanceof DOMException) ||
            (error.name !== 'AbortError' && !(direct && error.name === 'NotAllowedError'))) throw error
      }
      direct = false
    }
    signal.throwIfAborted()
    const { sRGBHex } = /** @type {{sRGBHex: string}} */ (picked)
    if (!/^#[a-f0-9]{6}$/i.test(sRGBHex)) return null
    const hex = sRGBHex.toUpperCase()
    return { hex, copied: await copy(hex) }
  } catch (error) {
    return signal.aborted || error instanceof DOMException && error.name === 'AbortError'
      ? null : { error: 'Výběr barvy se nepodařilo spustit.' }
  } finally {
    clearTimeout(timer)
    controller.abort()
    if (page.axoColorPicker?.id === id) delete page.axoColorPicker
  }
}

/** @param {Target | undefined} target */
function removePicker(target) {
  if (!target) return
  void chrome.scripting.executeScript({
    target: { tabId: target.tabId }, func: sampleInPage, args: [target.url, target.id, 'cancel'],
  }).catch(() => {})
}

/** @param {string} [message] */
function stop(message) {
  const previous = selection
  selection = undefined
  if (!previous) return
  clearTimeout(previous.timer)
  removePicker(previous.target)
  if (previous.owner) send(previous.owner, { type: 'AXO_COLOR_STATE', state: 'idle', message })
}

/** @param {Selection} session @param {number} tabId @param {'pick' | 'confirm'} mode */
async function pickInTab(session, tabId, mode) {
  const revision = ++session.revision
  removePicker(session.target)
  session.target = undefined
  session.waiting = undefined
  const tab = await chrome.tabs.get(tabId).catch(() => undefined)
  if (selection !== session || session.revision !== revision) return
  if (!tab?.active || tab.incognito || !tab.url || !/^https?:\/\//i.test(tab.url)) {
    if (!session.owner) stop()
    return
  }
  const target = { tabId, url: tab.url, id: crypto.randomUUID() }
  session.target = target
  try {
    const [frame] = await chrome.scripting.executeScript({
      target: { tabId }, func: sampleInPage, args: [target.url, target.id, mode],
    })
    if (selection !== session || session.target !== target) return
    const result = frame?.result
    if (result?.hex) {
      await record(result.hex, result.copied === true)
      if (selection === session) stop()
    } else stop(result?.error ?? 'Výběr barvy byl zrušen.')
  } catch {
    if (selection !== session || session.target !== target) return
    // Without access to the site, the user's click on AXO (or the shortcut) grants this tab.
    const blocked = session.owner && await missingAccess(target.url)
    if (selection !== session || session.target !== target) return
    if (!blocked || !session.owner) {
      stop('Na této kartě se pipetu nepodařilo spustit.')
      return
    }
    session.target = undefined
    session.waiting = tabId
    send(session.owner, { type: 'AXO_COLOR_STATE', state: 'armed',
      message: 'AXO nemá přístup k tomuto webu. Klikněte na ikonu AXO v liště prohlížeče nebo stiskněte Alt + Shift + C.' })
  }
}

/** The user clicked AXO on a tab the armed picker is waiting for. @param {chrome.tabs.Tab} tab */
export function grantColorPicker(tab) {
  const session = selection
  if (!session?.owner || tab.id === undefined || session.waiting !== tab.id || session.windowId !== tab.windowId) return false
  void pickInTab(session, tab.id, 'confirm')
  return true
}

chrome.tabs.onActivated.addListener(({ tabId, windowId }) => {
  const session = selection
  if (!session?.owner || session.windowId !== windowId) return
  if (tabId === session.appTabId) {
    session.revision++
    session.waiting = undefined
    removePicker(session.target)
    session.target = undefined
  } else {
    void pickInTab(session, tabId, 'confirm')
  }
})

chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (selection?.target?.tabId === tabId && change.url && change.url !== selection.target.url) stop()
})
chrome.tabs.onRemoved.addListener((tabId) => {
  if (selection?.target?.tabId === tabId) stop()
})

chrome.commands.onCommand.addListener((command, tab) => {
  if (macColorPickerDisabled || command !== 'pick-color' || tab?.id === undefined || tab.incognito) return
  stop()
  const session = { windowId: tab.windowId, timer: setTimeout(() => stop(), 25000), revision: 0 }
  selection = session
  void pickInTab(session, tab.id, 'pick')
})

/** @param {chrome.runtime.Port} port */
export function attachColorPicker(port) {
  ports.add(port)
  port.onDisconnect.addListener(() => {
    ports.delete(port)
    if (selection?.owner === port) stop()
  })
  port.onMessage.addListener((/** @type {unknown} */ received) => {
    const message = parseAppMessage(received)
    if (!message) return
    if (message.type === 'AXO_COLOR_SYNC') {
      void history().then((colors) => send(port, { type: 'AXO_COLOR_HISTORY', colors })).catch(() => {})
    }
    if (message.type === 'AXO_COLOR_CANCEL' && selection?.owner === port) stop()
    if (message.type === 'AXO_COLOR_ARM' && port.sender?.tab?.id !== undefined) {
      if (macColorPickerDisabled) {
        send(port, { type: 'AXO_COLOR_STATE', state: 'idle', message: macColorPickerMessage })
        return
      }
      stop()
      const tab = port.sender.tab
      selection = { owner: port, windowId: tab.windowId, appTabId: tab.id,
        timer: setTimeout(() => stop('Výběr barvy vypršel.'), 55000), revision: 0 }
      send(port, { type: 'AXO_COLOR_STATE', state: 'armed' })
    }
  })
}

/** @typedef {{id: string, hex: string, at: number, copied: boolean}} PickedColor */
/** @typedef {{id: string, tabId: number, url: string}} Target */
/** @typedef {{owner?: chrome.runtime.Port, windowId: number, appTabId?: number, timer: number, target?: Target, revision: number}} Selection */

const ports = new Set()
/** @type {Selection | undefined} */
let selection
let saving = Promise.resolve()

/** @param {chrome.runtime.Port} port @param {object} message */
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
  if (location.href !== expectedUrl) return null
  const page = /** @type {typeof globalThis & {
    axoColorPicker?: {id: string, controller: AbortController},
    EyeDropper?: new () => {open(options: {signal: AbortSignal}): Promise<{sRGBHex: string}>}
  }} */ (globalThis)
  if (mode === 'cancel') {
    if (page.axoColorPicker?.id === id) page.axoColorPicker.controller.abort()
    return null
  }
  if (!page.EyeDropper) return { error: 'Chrome na této stránce nepovoluje nativní pipetu.' }

  page.axoColorPicker?.controller.abort()
  const controller = new AbortController()
  page.axoColorPicker = { id, controller }
  const { signal } = controller
  const timer = setTimeout(() => controller.abort(), 25000)
  /** @type {HTMLDialogElement | undefined} */
  let dialog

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

  try {
    const eyeDropper = new page.EyeDropper()
    let picked
    if (mode === 'pick' && navigator.userActivation.isActive) {
      try {
        picked = await eyeDropper.open({ signal })
      } catch (error) {
        if (!(error instanceof DOMException) || error.name !== 'NotAllowedError') throw error
      }
    }
    if (!picked) {
      picked = await new Promise((resolve, reject) => {
        signal.throwIfAborted()
        dialog = document.createElement('dialog')
        dialog.dataset.axoColorPicker = id
        dialog.setAttribute('aria-label', 'AXO Color Picker')
        dialog.style.cssText = 'background:#fff;color:#171717;border:1px solid #ccc;border-radius:8px;padding:12px;box-shadow:0 6px 20px #0002;'
        const style = document.createElement('style')
        style.textContent = 'dialog[data-axo-color-picker]::backdrop { background: transparent !important; }'
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = 'Spustit pipetu AXO'
        button.style.cssText = 'background:#171717;color:#fff;border:0;border-radius:6px;padding:8px 12px;font:14px system-ui;cursor:pointer;'
        button.addEventListener('click', (event) => {
          if (!event.isTrusted || signal.aborted) return
          dialog?.remove()
          // Let Chrome paint the page without the dialog before the pipette
          // takes its first screen sample. The trusted click is still active.
          requestAnimationFrame(() => requestAnimationFrame(() => {
            if (!signal.aborted) eyeDropper.open({ signal }).then(resolve, reject)
          }))
        })
        dialog.addEventListener('cancel', (event) => {
          event.preventDefault()
          controller.abort()
        })
        signal.addEventListener('abort', () => reject(signal.reason), { once: true })
        dialog.append(style, button)
        document.documentElement.append(dialog)
        dialog.showModal()
      })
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
    dialog?.remove()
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
    if (selection === session && session.target === target) stop('Na této kartě se pipetu nepodařilo spustit.')
  }
}

chrome.tabs.onActivated.addListener(({ tabId, windowId }) => {
  const session = selection
  if (!session?.owner || session.windowId !== windowId) return
  if (tabId === session.appTabId) {
    session.revision++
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
  if (command !== 'pick-color' || tab?.id === undefined || tab.incognito) return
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
  port.onMessage.addListener((message) => {
    if (!message || typeof message !== 'object' || Object.keys(message).length !== 1) return
    if (message.type === 'AXO_COLOR_SYNC') {
      void history().then((colors) => send(port, { type: 'AXO_COLOR_HISTORY', colors })).catch(() => {})
    }
    if (message.type === 'AXO_COLOR_CANCEL' && selection?.owner === port) stop()
    if (message.type === 'AXO_COLOR_ARM' && port.sender?.tab?.id !== undefined) {
      stop()
      const tab = port.sender.tab
      selection = { owner: port, windowId: tab.windowId, appTabId: tab.id,
        timer: setTimeout(() => stop('Výběr barvy vypršel.'), 55000), revision: 0 }
      send(port, { type: 'AXO_COLOR_STATE', state: 'armed' })
    }
  })
}

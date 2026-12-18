import { openTabPanel, panelTabId } from './tabPanel.js'
import { accessLost, accessState, onAccessRemoved } from './siteAccess.js'
import { patternCovers } from './protocol.js'

/** @param {(sender?:chrome.runtime.MessageSender)=>boolean} trusted @param {(value:unknown)=>URL|undefined} pageUrl */
export function installXrayLaunch(trusted, pageUrl) {
  /** @type {Map<number,{id:number,url:string,expires:number,layer?:string}>} */
  const intents = new Map()
  /** @param {chrome.tabs.Tab} tab @param {string} [layer] */
  async function arm(tab, layer = 'Assets') {
    if (tab.incognito || tab.id === undefined || !tab.url || !pageUrl(tab.url) || tab.pendingUrl) return
    const intent = { id: tab.id, url: tab.url, layer, expires: Date.now() + 10000 }
    intents.set(tab.windowId, intent)
    setTimeout(() => { if (intents.get(tab.windowId) === intent) intents.delete(tab.windowId) }, 10000)
    await chrome.tabs.update(tab.id, { active: true })
    await chrome.runtime.sendMessage({ type: 'AXO_XRAY_ARMED', id: tab.id }).catch(() => {})
  }
  chrome.tabs.onActivated.addListener(({tabId,windowId}) => {
    if (intents.get(windowId)?.id !== tabId) intents.delete(windowId)
  })
  chrome.tabs.onUpdated.addListener((id, change, tab) => {
    if ((change.url || change.status === 'loading') && intents.get(tab.windowId)?.id === id) intents.delete(tab.windowId)
  })
  chrome.commands.onCommand.addListener((command, tab) => {
    if (command === 'start-xray' && tab?.id !== undefined && !tab.incognito && pageUrl(tab.url)) {
      void openTabPanel(tab.id).then(() => arm(tab)).catch(() => {})
    }
  })
  chrome.runtime.onMessage.addListener((m, sender, reply) => {
    if (!trusted(sender) || !m || typeof m !== 'object') return
    if (m.type === 'AXO_XRAY_LAUNCH' && sender.tab && Number.isInteger(m.id)) {
      chrome.tabs.get(m.id).then(async tab => {
        if (tab.windowId !== m.windowId || tab.url !== m.url || tab.incognito || tab.pendingUrl || !pageUrl(tab.url)) return false
        await chrome.windows.update(tab.windowId, { focused: true })
        await arm(tab, m.layer)
        return true
      }).then(reply, () => reply(false))
      return true
    }
    if (m.type === 'AXO_XRAY_LOCATE' && sender.tab && Number.isInteger(m.id) && Number.isInteger(m.windowId)) {
      locate(m).then(reply, () => reply('unavailable'))
      return true
    }
    if (m.type === 'AXO_XRAY_EVIDENCE' && (sender.tab || panelTabId(sender.url) === m.id) && Number.isInteger(m.id) && Number.isInteger(m.windowId)) {
      evidence(m).then(reply, () => reply({ result: 'unavailable' }))
      return true
    }
    if (m.type === 'AXO_XRAY_TAKE' && !sender.tab && panelTabId(sender.url) === m.id) {
      const intent = intents.get(m.windowId)
      const match = intent && intent.id === m.id && intent.url === m.url && intent.expires > Date.now()
      if (match) intents.delete(m.windowId)
      reply(match ? intent.layer : false)
    }
  })
  /**
   * #56/#53: one heading or link of the current Inspector analysis, validated. Only the document whose read
   * collected it knows its locator, so a reload or another tab refuses.
   * @param {{url:unknown,target:unknown}} m
   */
  function liveTarget(m) {
    const t = /** @type {{kind?:unknown,locator?:unknown,index?:unknown,level?:unknown,text?:unknown,url?:unknown,anchor?:unknown}} */ (m.target ?? {})
    if (typeof t !== 'object' || typeof t.locator !== 'string' || !/^[0-9a-f-]{36}$/.test(t.locator) ||
        !Number.isSafeInteger(t.index) || Number(t.index) < 0 ||
        typeof m.url !== 'string' || !pageUrl(m.url)) return undefined
    const base = { locator: t.locator, index: Number(t.index) }
    if (t.kind === 'link') {
      return typeof t.url === 'string' && t.url.length <= 2048 && /^https?:\/\//.test(t.url) && typeof t.anchor === 'string' && t.anchor.length <= 256
        ? { ...base, kind: /** @type {const} */ ('link'), url: t.url, anchor: t.anchor } : undefined
    }
    return t.kind === undefined && Number.isInteger(t.level) && Number(t.level) >= 1 && Number(t.level) <= 6 &&
      typeof t.text === 'string' && t.text.length <= 2048 ? { ...base, level: Number(t.level), text: t.text } : undefined
  }
  /**
   * The exact live tab still shows the very URL the app checked, with access to the site; the content
   * script is loaded and its document identified, so every later phase runs in that one document.
   * @param {{id:number,windowId:number,url:unknown}} m @param {string} url
   */
  async function liveDocument(m, url) {
    const valid = async () => {
      const tab = await chrome.tabs.get(m.id)
      return tab.windowId === m.windowId && tab.url === url && !tab.incognito && !tab.pendingUrl && tab.status === 'complete'
    }
    if (!await valid()) return 'unavailable'
    const grant = await accessState(url)
    if (!grant.granted) return 'access'
    const [loaded] = await chrome.scripting.executeScript({target:{tabId:m.id},files:['app/content.js']})
    return { valid, grant, documentId: loaded.documentId }
  }
  /**
   * #56/#53: outline one heading or link on its exact live tab. Both phases run in one document: the check
   * before the tab is shown and the outline after, with the access confirmed again in between. Nothing is
   * read back except the outcome.
   * @param {{id:number,windowId:number,url:unknown,target:unknown}} m
   */
  async function locate(m) {
    const target = liveTarget(m)
    if (!target) return 'unavailable'
    const url = /** @type {string} */ (m.url)
    const live = await liveDocument(m, url)
    if (typeof live === 'string') return live
    /** @param {boolean} reveal */
    const run = async reveal => {
      const [found] = await chrome.scripting.executeScript({target:{tabId:m.id,documentIds:[live.documentId]},
        func:(/** @type {string} */ address, /** @type {typeof target} */ element, /** @type {boolean} */ show) =>
          window.axoContent.locate(address, element, show), args:[url, target, reveal]})
      return typeof found?.result === 'string' ? found.result : 'unavailable'
    }
    const checked = await run(false)
    if (checked !== 'found') return checked
    if (await accessLost(live.grant)) return 'access'
    if (!await live.valid()) return 'unavailable'
    await chrome.windows.update(m.windowId, { focused: true })
    await chrome.tabs.update(m.id, { active: true })
    if (await accessLost(live.grant)) return 'access'
    return run(true)
  }
  /**
   * #63: the masked HTML excerpt of one heading or link, read in its document without showing or changing
   * the tab. Only the bounded text excerpt returns; it is discarded if access was lost meanwhile.
   * @param {{id:number,windowId:number,url:unknown,target:unknown}} m
   */
  async function evidence(m) {
    const target = liveTarget(m)
    if (!target) return { result: 'unavailable' }
    const url = /** @type {string} */ (m.url)
    const live = await liveDocument(m, url)
    if (typeof live === 'string') return { result: live }
    const [read] = await chrome.scripting.executeScript({target:{tabId:m.id,documentIds:[live.documentId]},
      func:(/** @type {string} */ address, /** @type {typeof target} */ element) => window.axoContent.evidence(address, element), args:[url, target]})
    const answer = read?.result
    if (await accessLost(live.grant)) return { result: 'access' }
    if (!await live.valid()) return { result: 'unavailable' }
    const result = typeof answer?.result === 'string' ? answer.result : 'unavailable'
    return typeof answer?.html === 'string' ? { result, html: answer.html.slice(0, 4000) } : { result }
  }
  chrome.runtime.onConnect.addListener(port => {
    if (port.name !== 'axo-xray-panel' || !trusted(port.sender) || port.sender?.tab) return
    let closed = false
    let started = false
    let address = ''
    const unwatch = onAccessRemoved(patterns => {
      if (patterns.some(p => patternCovers(p, address))) close()
    })
    function close() {
      closed = true
      unwatch()
      port.disconnect()
    }
    port.onDisconnect.addListener(() => { closed = true; unwatch() })
    port.onMessage.addListener(async m => {
      if (started || panelTabId(port.sender?.url) !== m.id || !Number.isInteger(m.id) || !pageUrl(m.url)) return close()
      started = true
      address = m.url
      const valid = async () => {
        const tab = await chrome.tabs.get(m.id)
        return !closed && tab.active && !tab.incognito && !tab.pendingUrl && tab.status === 'complete' &&
          tab.windowId === m.windowId && tab.url === address
      }
      try {
        const grant = await accessState(address)
        if (!grant.granted || !await valid()) return close()
        const [loaded] = await chrome.scripting.executeScript({target:{tabId:m.id},files:['app/content.js']})
        const nonce = crypto.randomUUID()
        const [ready] = await chrome.scripting.executeScript({target:{tabId:m.id,documentIds:[loaded.documentId]},
          func:(url, token, layer) => window.axoContent.prepare(url, token, layer),args:[address,nonce,m.layer ?? "Assets"]})
        if (!ready.result || await accessLost(grant) || !await valid()) return close()
        port.postMessage({ documentId: loaded.documentId, nonce })
      } catch { close() }
    })
  })
}

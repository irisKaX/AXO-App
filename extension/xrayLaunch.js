import { panelTabId } from './tabPanel.js'
import { accessLost, accessState, onAccessRemoved } from './siteAccess.js'
import { NATIVE_APP, patternCovers } from './protocol.js'

/**
 * @typedef {{token:string,id:number,url:string,section:string,expires:number,documentId:string,grant:Awaited<ReturnType<typeof accessState>>}} Handoff
 */
/** @param {(sender?:chrome.runtime.MessageSender)=>boolean} trusted @param {(value:unknown)=>URL|undefined} pageUrl */
export function installXrayLaunch(trusted, pageUrl) {
  // One owner for both entry paths. Only an already open panel can subscribe to the selection.
  /** @type {Map<number,{close:()=>void,ready:boolean,layer:string,url:string,windowId:number,follow:(p:chrome.runtime.Port)=>void,resume:()=>Promise<boolean>}>} */
  const sessions = new Map()
  /** @type {Map<string,Handoff>} */
  const requests = new Map()
  /** @type {Map<string,Handoff>} */
  const reads = new Map()

  /** @param {{id:number,url:string,windowId:number,layer?:string}} m @param {chrome.runtime.Port} [panel] */
  async function start(m, panel) {
    const { id, windowId } = m
    let url = m.url
    sessions.get(id)?.close()
    /** @type {chrome.runtime.Port | undefined} */
    let port
    /** @type {unknown} */
    let latest
    // A tab-specific Side Panel is unmounted when the user switches tabs. It is a
    // subscriber, not the owner of the independently connected document.
    /** @param {chrome.runtime.Port} listener */
    function follow(listener) {
      if (panel && panel !== listener) panel.disconnect()
      panel = listener
      listener.onDisconnect.addListener(() => { if (panel === listener) panel = undefined })
      if (latest && session.ready) listener.postMessage(latest)
    }
    // A connected port alone does not mean the content script mounted a toolbar.
    /** @type {(ok:boolean)=>void} */
    let acknowledge = () => {}
    const mounted = new Promise(resolve => { acknowledge = resolve })
    const session = { close, ready:false, get url() { return url }, windowId, follow, resume, layer: m.layer || 'Universal' }
    sessions.set(id, session)
    const unwatch = onAccessRemoved(patterns => {
      if (patterns.some(p => patternCovers(p, url))) close()
    })
    function close() {
      if (sessions.get(id) !== session) return
      sessions.delete(id)
      acknowledge(false)
      unwatch()
      port?.disconnect()
      panel?.disconnect()
    }
    if (panel) follow(panel)
    async function resume() {
      const tab = await chrome.tabs.get(id)
      if (!session.ready || tab.windowId !== windowId || tab.url !== url || tab.incognito || tab.pendingUrl ||
          tab.status !== 'complete' || !(await accessState(url)).granted || sessions.get(id) !== session) return false
      await chrome.windows.update(windowId, {focused:true})
      if (sessions.get(id) !== session) return false
      await chrome.tabs.update(id, {active:true})
      return true
    }
    const active = async () => {
      const tab = await chrome.tabs.get(id)
      return sessions.get(id) === session && tab.active && !tab.incognito && !tab.pendingUrl &&
        tab.status === 'complete' && tab.windowId === windowId && tab.url === url
    }
    try {
      if (!await active()) return false
      const live = await liveDocument(m, url)
      if (typeof live === 'string') return false
      const nonce = crypto.randomUUID()
      const [ready] = await chrome.scripting.executeScript({target:{tabId:id,documentIds:[live.documentId]},
        func:(address, token, layer) => window.axoContent.prepare(address, token, /** @type {import('../src/modules/xray/layers').Mode} */ (layer)), args:[url,nonce,session.layer]})
      if (!ready.result || await accessLost(live.grant) || !await active()) return false
      port = chrome.tabs.connect(id, {name:nonce, documentId:live.documentId})
      port.onDisconnect.addListener(() => { void chrome.runtime.lastError; close() })
      port.onMessage.addListener(async message => {
        if (sessions.get(id) !== session || message.keepAlive) return
        // Only the connected document may report an O₂ FAQ expansion. Keep
        // the original origin, path and query for resume, panel and Inspector.
        if (message.faqFragment !== undefined) {
          const id = message.faqFragment
          if (new URL(url).hostname !== 'www.o2.cz' || typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(id)) return close()
          url = url.split('#')[0] + '#' + id
          return
        }
        if (message.status) return close()
        if (!message.open) {
          if (!session.ready) {
            if (message.layer !== session.layer) return close()
            acknowledge(true)
            latest = message
            return
          }
          if (message.layer) session.layer = message.layer
          latest = message
          try { panel?.postMessage(message) } catch { panel = undefined }
          return
        }
        if (!session.ready) return
        // This document-bound port is the only route to a one-use Inspector request.
        const { section, token } = message.open
        if (!['Links','Images','Headings'].includes(section) || !/^[a-f0-9-]{36}$/.test(token)) return
        try {
          if (await accessLost(live.grant) || !await active()) return close()
          requests.set(token, { token, id, url, section, grant:live.grant, documentId:live.documentId, expires: Date.now() + 20000 })
          setTimeout(() => requests.delete(token), 20000)
          const query = new URLSearchParams({tab:String(id), detail:section, item:'xray:' + token})
          await chrome.tabs.create({windowId, url:chrome.runtime.getURL(NATIVE_APP) + '#/inspector?' + query})
          close() // Detail is an explicit handoff, unlike an ordinary tab switch.
        } catch { requests.delete(token); close() }
      })
      const timeout = setTimeout(close, 8000)
      try {
        if (!await mounted || await accessLost(live.grant) || !await active()) return false
        session.ready = true
        try { panel?.postMessage(latest) } catch { panel = undefined }
        return true
      } finally { clearTimeout(timeout) }
    } finally { if (!session.ready) close() }
  }

  /** @param {chrome.tabs.Tab} tab @param {string} [layer] */
  async function arm(tab, layer = 'Universal') {
    const { id, url, windowId } = tab
    if (tab.incognito || id === undefined || !url || !pageUrl(url) || tab.pendingUrl) return false
    if (tab.status !== 'complete' || !(await accessState(url)).granted) return false
    await chrome.tabs.update(id, { active: true })
    if (!await start({ id, url, windowId, layer })) return false
    void chrome.runtime.sendMessage({ type:'AXO_XRAY_ARMED', id }).catch(() => {})
    return true
  }
  chrome.commands.onCommand.addListener((command, tab) => {
    if (command === 'start-xray' && tab?.id !== undefined && !tab.incognito && pageUrl(tab.url)) {
      void arm(tab).catch(() => false).then(ok => {
        if (!ok) return chrome.tabs.create({windowId:tab.windowId, url:chrome.runtime.getURL(NATIVE_APP) + '#/inspector?tab=' + tab.id + '&xray=failed'})
      }).catch(() => {})
    }
  })
  chrome.runtime.onMessage.addListener((m, sender, reply) => {
    if (!trusted(sender) || !m || typeof m !== 'object') return
    if (m.type === 'AXO_XRAY_LAUNCH' && sender.tab && Number.isInteger(m.id)) {
      chrome.tabs.get(m.id).then(async tab => {
        if (tab.windowId !== m.windowId || tab.url !== m.url || tab.incognito || tab.pendingUrl || !pageUrl(tab.url)) return false
        await chrome.windows.update(tab.windowId, { focused: true })
        const started = await arm(tab, m.layer).catch(() => false)
        if (!started && !sessions.has(m.id)) {
          // Show the error at the launch point if the user hasn't moved elsewhere.
          const current = await chrome.tabs.get(m.id)
          if (current.active && current.windowId === m.windowId && current.url === m.url &&
              !current.pendingUrl && sender.tab?.id !== undefined) await chrome.tabs.update(sender.tab.id, {active:true})
        }
        return started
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
    if (sender.tab && m.type === 'AXO_XRAY_STATUS') {
      const session = sessions.get(m.id)
      reply(session?.ready ? session.layer : undefined)
    }
    if (sender.tab && m.type === 'AXO_XRAY_RETURN' && Number.isInteger(m.id)) {
      const session = sessions.get(m.id)
      if (!session) { reply(false); return }
      session.resume().then(reply, () => reply(false))
      return true
    }
    if ((sender.tab || panelTabId(sender.url) === m.id) && m.type === 'AXO_XRAY_STOP') { sessions.get(m.id)?.close(); reply(true) }
    if (sender.tab && m.type === 'AXO_XRAY_CONSUME') {
      const request = requests.get(m.token)
      if (!request || request.id !== m.id || request.section !== m.section || request.expires < Date.now()) {
        reply(false)
        return
      }
      requests.delete(m.token)
      const inspector = sender.documentId
      chrome.tabs.get(m.id).then(async tab => {
        if (!inspector || tab.incognito || tab.pendingUrl || tab.url !== request.url || await accessLost(request.grant)) return reply(false)
        const [result] = await chrome.scripting.executeScript({target:{tabId:m.id, documentIds:[request.documentId]},
          func:() => window.axoPending?.token})
        if (result?.result !== request.token) return reply(false)
        reads.set(inspector, request)
        setTimeout(() => reads.delete(inspector), 20000)
        reply(true)
      }).catch(() => reply(false))
      return true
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
    let started = false
    port.onMessage.addListener(m => {
      if (started || panelTabId(port.sender?.url) !== m.id || !Number.isInteger(m.id) || !pageUrl(m.url)) return port.disconnect()
      started = true
      if (m.follow) {
        const session = sessions.get(m.id)
        if (!session || session.windowId !== m.windowId || session.url !== m.url) return port.disconnect()
        session.follow(port)
        return
      }
      void start(m, port).catch(() => port.disconnect())
    })
  })

  // Only the native Inspector document that redeemed this request can consume its selection.
  return (/** @type {string | undefined} */ inspector) => {
    if (!inspector) return
    const request = reads.get(inspector)
    reads.delete(inspector)
    return request
  }
}

import { useLayoutEffect, useRef, useState } from 'react'
import { webOrigin } from '../../../extension/protocol.js'
import { nativeApp, type BrowserTab } from './bridge'
import { covers, type SiteAccess } from './siteAccess'

// One explicit user intent at a time. A grant may survive a tab change, the action must not.
export function useSiteAction(access: SiteAccess, url: string, tab: BrowserTab | undefined,
  configuration: string, port?: chrome.runtime.Port) {
  const operation = useRef(0)
  const origin = webOrigin(url)
  const [status, setStatus] = useState<'idle' | 'asking' | 'denied' | 'changed'>('idle')
  const busy = useRef(false)
  const allowed = !!origin && covers(access, url)
  useLayoutEffect(() => {
    function invalidate() {
      operation.current++
      busy.current = false
      setStatus('idle')
    }
    function changed(message: { type: string; tabId: number }) {
      if (message.type === 'AXO_TAB_CHANGED' && message.tabId === tab?.id) invalidate()
    }
    invalidate()
    port?.onMessage.addListener(changed)
    return () => {
      operation.current++
      port?.onMessage.removeListener(changed)
    }
  }, [configuration, tab?.windowId, url, port])
  useLayoutEffect(() => { if (allowed) setStatus('idle') }, [allowed])

  async function ask() {
    if (!origin || !access.managed || busy.current) return false
    if (allowed) return true
    busy.current = true
    const id = ++operation.current
    const route = location.hash
    setStatus('asking')
    try {
      // The public tab list deliberately omits queries and fragments. Compare privately in memory.
      const current = async () => {
        if (!nativeApp || !tab) return url
        const t = await chrome.tabs.get(tab.id)
        if (t.pendingUrl || t.incognito || t.windowId !== tab.windowId || !t.url || webOrigin(t.url) !== origin)
          throw new Error()
        return t.url
      }
      const before = await current()
      if (id !== operation.current || route !== location.hash) return false
      const ok = await access.request([origin])
      if (id !== operation.current) return false
      if (!ok) {
        setStatus('denied')
        return false
      }
      return before === await current() && id === operation.current && route === location.hash
    } catch {
      if (id === operation.current) setStatus('changed')
      return false
    } finally {
      if (id === operation.current) {
        busy.current = false
        setStatus(s => s === 'asking' ? 'idle' : s)
      }
    }
  }
  return { origin, status, allowed, ask, managed: access.managed }
}
export type SiteAction = ReturnType<typeof useSiteAction>

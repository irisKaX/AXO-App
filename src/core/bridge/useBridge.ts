import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { ACCESS_BATCH, patternCovers } from '../../../extension/protocol.js'
import { protection } from '../data/identity'
import { supports } from './capabilities'
import type { AccessGrant, SiteAccess } from './siteAccess'
import {
  connectToBridge, openBridge, post, type BridgeEvent, type BridgeStatus, type BrowserTab, type Capture,
  type PageSelection,
} from './bridge'

export function useBridge(selection: PageSelection | null, onInvalidate?: () => void, onAddressChange?: (tabId?: number) => void, context?: PageSelection | null, onRevoke = onInvalidate) {
  const [status, setStatus] = useState<BridgeStatus>({ label: 'Not connected' })
  const [port, setPort] = useState<chrome.runtime.Port>()
  const [tabs, setTabs] = useState<BrowserTab[]>([])
  const [result, setResult] = useState<{ selection: PageSelection; capture: Capture }>()
  const requestId = useRef(0)
  const pending = useRef<{ id: number; source: PageSelection } | null>(null)
  const [grants, setGrants] = useState<AccessGrant[]>([])
  const accessRequests = useRef(new Map<number, (granted: boolean) => void>())
  const nextAccess = useRef(0)
  const resultRef = useRef(result)
  resultRef.current = result

  function settleAccess() {
    for (const resolve of accessRequests.current.values()) resolve(false)
    accessRequests.current.clear()
  }

  function request(channel: chrome.runtime.Port, source: PageSelection | null, selected?: PageSelection | null) {
    const id = ++requestId.current
    pending.current = source ? { id, source } : null
    setResult(undefined)
    try {
      if (source) post(channel, { type: 'AXO_METADATA', id, source })
      else if (selected) post(channel, { type: 'AXO_SELECT_SOURCE', source: selected })
      else post(channel, { type: 'AXO_CANCEL' })
    } catch {
      if (source) setResult({ selection: source, capture: { error: 'The extension disconnected.' } })
    }
  }

  const onEvent = useEffectEvent((message: BridgeEvent, channel: chrome.runtime.Port) => {
    if (message.type === 'AXO_TABS') {
      // The bridge resends the list on every keep-alive; an unchanged list must not re-render the app.
      setTabs((current) => current.length === message.tabs.length && current.every((tab, index) => {
        const next = message.tabs[index]
        return tab.id === next.id && tab.windowId === next.windowId && tab.url === next.url && tab.title === next.title && tab.hasQuery === next.hasQuery && tab.pageVariant === next.pageVariant
      }) ? current : message.tabs)
    }
    if (message.type === 'AXO_TAB_CHANGED' && onInvalidate) {
      if (!message.reload) onAddressChange?.(message.tabId)
      // Wait for the refreshed URL and query flag before showing stored evidence.
      setTabs(current => current.filter(tab => tab.id !== message.tabId))
    }
    if (message.type === 'AXO_TAB_CHANGED' && selection?.kind === 'tab' && selection.tabId === message.tabId) {
      if (onInvalidate) {
        request(channel, null)
        onInvalidate()
      } else request(channel, selection)
    }
    if (message.type === 'AXO_ACCESS') {
      setGrants(message.grants)
      const address = selection?.kind === 'url' ? selection.url : tabs.find(tab => tab.id === selection?.tabId)?.url
      const capture = resultRef.current?.selection === selection ? resultRef.current?.capture : undefined
      const resultUrl = capture && 'data' in capture ? capture.data.url : undefined
      if (onRevoke && [address, resultUrl].some(url => url && !message.grants.some(({ pattern }) => patternCovers(pattern, url)))) {
        request(channel, null)
        onRevoke()
        return
      }
      // A changed grant alone is not consent to run an analysis. The initiating action resumes it.
    }
    if (message.type === 'AXO_ACCESS_RESULT') {
      accessRequests.current.get(message.id)?.(message.granted)
      accessRequests.current.delete(message.id)
    }
    if (message.type === 'AXO_RESULT' && selection && pending.current?.source === selection &&
        message.id === pending.current.id) {
      // A previously installed Bridge cannot establish which fields came
      // from editable DOM. Do not expose that snapshot to UI or storage.
      const capture = message.result
      setResult({ selection, capture: 'data' in capture && capture.data.protection !== protection
        ? { error: 'Pro bezpečné načtení stránky aktualizujte AXO Data Bridge a obnovte kartu.' } : capture })
    }
  })

  const invalidateInspector = useEffectEvent(() => { onInvalidate?.(); onAddressChange?.() })

  useEffect(() => {
    let disposed = false
    let opening = false
    let channel: chrome.runtime.Port | undefined

    async function connect() {
      if (disposed || opening || channel || document.hidden) return
      opening = true
      try {
        const next = await connectToBridge()
        if (disposed) return
        channel = next.label === 'Connected' ? openBridge() : undefined
        setStatus(next.label === 'Connected' && !channel ? { label: 'Not connected' } : next)
        if (!channel) return

        const active = channel
        active.onMessage.addListener((message: BridgeEvent) => {
          if (!disposed && channel === active) onEvent(message, active)
        })
        active.onDisconnect.addListener(() => {
          // Reading lastError handles a worker shutdown or a failed connection.
          void globalThis.chrome?.runtime?.lastError
          if (disposed) return
          channel = undefined
          invalidateInspector()
          pending.current = null
          setResult(undefined)
          setPort(undefined)
          setTabs([])
          setGrants([])
          settleAccess()
          setStatus({ label: 'Not connected' })
        })
        setPort(active)
      } finally {
        opening = false
      }
    }

    void connect()
    const timer = window.setInterval(() => {
      if (!channel) {
        void connect()
      } else if (!document.hidden) {
        // Chrome keeps a worker listening to a port alive while it receives traffic.
        try {
          post(channel, { type: 'AXO_SYNC' })
        } catch {
          // onDisconnect will clear the channel.
        }
      }
    }, 10000)
    window.addEventListener('focus', connect)
    document.addEventListener('visibilitychange', connect)
    return () => {
      disposed = true
      window.clearInterval(timer)
      window.removeEventListener('focus', connect)
      document.removeEventListener('visibilitychange', connect)
      channel?.disconnect()
    }
  }, [])

  useEffect(() => {
    if (port) request(port, selection, context)
  }, [port, selection, context])

  const managed = supports(status, 'site-access')
  const access = useMemo<SiteAccess>(() => ({
    managed,
    grants,
    // One request covers at most ACCESS_BATCH sites; further sites are asked for afterwards.
    request: (requested) => new Promise<boolean>((resolve) => {
      const origins = requested.slice(0, ACCESS_BATCH)
      if (!port || !managed || !origins.length) return resolve(false)
      const id = ++nextAccess.current
      accessRequests.current.set(id, resolve)
      try {
        post(port, { type: 'AXO_ACCESS_REQUEST', id, origins })
      } catch {
        accessRequests.current.delete(id)
        resolve(false)
      }
    }),
    revoke: (pattern) => {
      try { if (port && managed) post(port, { type: 'AXO_ACCESS_REVOKE', pattern }) } catch { /* The bridge disconnected. */ }
    },
  }), [port, managed, grants])

  const capture = result?.selection === selection ? result.capture : undefined
  return { status, tabs, capture, port, access, reading: Boolean(port && selection && !capture) }
}

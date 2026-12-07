import { useEffect, useEffectEvent, useRef, useState } from 'react'
import {
  connectToBridge, openBridge, type BridgeEvent, type BridgeStatus, type BrowserTab, type Capture,
  type PageSelection,
} from './bridge'

export function useBridge(selection: PageSelection | null) {
  const [status, setStatus] = useState<BridgeStatus>({ label: 'Not connected' })
  const [port, setPort] = useState<chrome.runtime.Port>()
  const [tabs, setTabs] = useState<BrowserTab[]>([])
  const [result, setResult] = useState<{ selection: PageSelection; capture: Capture }>()
  const requestId = useRef(0)
  const pending = useRef<{ id: number; source: PageSelection } | null>(null)

  function request(channel: chrome.runtime.Port, source: PageSelection | null) {
    const id = ++requestId.current
    pending.current = source ? { id, source } : null
    setResult(undefined)
    try {
      channel.postMessage(source ? { type: 'AXO_METADATA', id, source } : { type: 'AXO_CANCEL' })
    } catch {
      if (source) setResult({ selection: source, capture: { error: 'The extension disconnected.' } })
    }
  }

  const onEvent = useEffectEvent((message: BridgeEvent, channel: chrome.runtime.Port) => {
    if (message.type === 'AXO_TABS') {
      // The bridge resends the list on every keep-alive; an unchanged list must not re-render the app.
      setTabs((current) => current.length === message.tabs.length && current.every((tab, index) => {
        const next = message.tabs[index]
        return tab.id === next.id && tab.url === next.url && tab.title === next.title
      }) ? current : message.tabs)
    }
    if (message.type === 'AXO_TAB_CHANGED' && selection?.kind === 'tab' && selection.tabId === message.tabId) {
      request(channel, selection)
    }
    if (message.type === 'AXO_RESULT' && selection && pending.current?.source === selection &&
        message.id === pending.current.id) {
      setResult({ selection, capture: message.result })
    }
  })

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
          pending.current = null
          setResult(undefined)
          setPort(undefined)
          setTabs([])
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
          channel.postMessage({ type: 'AXO_SYNC' })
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
    if (port) request(port, selection)
  }, [port, selection])

  const capture = result?.selection === selection ? result.capture : undefined
  return { status, tabs, capture, port, reading: Boolean(port && selection && !capture) }
}

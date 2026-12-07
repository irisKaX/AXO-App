import { useEffect, useRef, useState } from 'react'

export type ColorRecord = { id: string; hex: string; at: number; copied?: boolean }

export function isColorRecord(value: unknown): value is ColorRecord {
  if (!value || typeof value !== 'object') return false
  const { id, hex, at, copied } = value as Partial<ColorRecord>
  return typeof id === 'string' && id.length > 0 && id.length <= 128 &&
    typeof hex === 'string' && /^#[a-f0-9]{6}$/i.test(hex) &&
    typeof at === 'number' && Number.isFinite(at) &&
    (copied === undefined || typeof copied === 'boolean')
}

type ColorEvent =
  | { type: 'AXO_COLOR_HISTORY'; colors: ColorRecord[] }
  | { type: 'AXO_COLOR_STATE'; state: 'armed' | 'idle'; message?: string }

export function useColorBridge(port?: chrome.runtime.Port) {
  const [availablePort, setAvailablePort] = useState<chrome.runtime.Port>()
  const [armedPort, setArmedPort] = useState<chrome.runtime.Port>()
  const [colors, setColors] = useState<ColorRecord[]>([])
  const [message, setMessage] = useState<{ port: chrome.runtime.Port; text: string }>()
  const intent = useRef<chrome.runtime.Port | undefined>(undefined)
  const armed = !!port && armedPort === port

  useEffect(() => {
    if (!port) return
    const current = port

    function sync() {
      try { current.postMessage({ type: 'AXO_COLOR_SYNC' }) } catch { /* The bridge disconnected. */ }
    }

    function onEvent(event: ColorEvent) {
      if (event.type === 'AXO_COLOR_HISTORY' && Array.isArray(event.colors)) {
        setAvailablePort(current)
        setColors(event.colors.filter(isColorRecord).slice(0, 10))
      }
      if (event.type === 'AXO_COLOR_STATE') {
        intent.current = event.state === 'armed' ? current : undefined
        setArmedPort(intent.current)
        setMessage(event.message ? { port: current, text: event.message } : undefined)
      }
    }

    current.onMessage.addListener(onEvent)
    sync()
    const timer = window.setInterval(() => {
      // Keep the worker reachable while AXO is in the background and armed.
      if (intent.current === current) sync()
    }, 10000)
    return () => {
      current.onMessage.removeListener(onEvent)
      clearInterval(timer)
      if (intent.current === current) intent.current = undefined
    }
  }, [port])

  function arm() {
    if (!port || port !== availablePort) return false
    try {
      port.postMessage({ type: 'AXO_COLOR_ARM' })
      intent.current = port
      setArmedPort(port)
      setMessage(undefined)
      return true
    } catch {
      return false
    }
  }

  function cancel() {
    if (!port || intent.current !== port) return
    intent.current = undefined
    setArmedPort(undefined)
    try { port.postMessage({ type: 'AXO_COLOR_CANCEL' }) } catch { /* The bridge disconnected. */ }
  }

  return { arm, cancel, armed, colors, message: message?.port === port ? message?.text : undefined }
}

export type ColorBridge = ReturnType<typeof useColorBridge>

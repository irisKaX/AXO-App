// Hledání with a simulated Data Bridge port, bundled by check-bridge.mjs and run in Chrome: the real component,
// collector and database; only the port and the granted web access are controlled by the check.
import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import type { BridgePort, BridgeStatus } from '../src/core/bridge/bridge'
import { collectServed, readPage } from '../src/core/collector/collector'
import { clearPages, savePages } from '../src/core/data/pages'
import { Search } from '../src/tools/search/Search'

export { clearPages, collectServed, readPage, savePages }

export function mount() {
  const posted: { type: string }[] = []
  const listeners = new Set<(message: unknown) => void>()
  const port = {
    postMessage: (message: { type: string }) => { posted.push(message) },
    onMessage: { addListener: (listener: (message: unknown) => void) => listeners.add(listener), removeListener: (listener: (message: unknown) => void) => listeners.delete(listener) },
    onDisconnect: { addListener: () => {}, removeListener: () => {} },
    disconnect: () => {},
  } as unknown as BridgePort
  const connection: BridgeStatus = { label: 'Connected', version: '0.6.0', capabilities: ['site-fetch', 'site-access'] }
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  const render = (granted: boolean) => root.render(createElement(Search, {
    hidden: false, port, connection, onIndexChange: () => {},
    access: { managed: true, grants: granted ? [{ pattern: 'https://www.o2.cz/*', persistent: true }] : [], request: async () => false, revoke: () => {} },
  }))
  render(true)
  const click = (label: string) => Array.from(host.querySelectorAll('button')).find((button) => button.textContent?.startsWith(label))?.click()
  const enabled = (label: string) => Array.from(host.querySelectorAll('button')).some((button) => button.textContent?.startsWith(label) && !button.disabled)
  // Answers a site fetch as Data Bridge would; a query is typed and submitted like an editor does.
  const reply = (message: unknown) => listeners.forEach(listener => listener(message))
  const find = (query: string) => {
    const field = host.querySelector<HTMLInputElement>('input[type=search]')!
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, query)
    field.dispatchEvent(new Event('input', { bubbles: true }))
    setTimeout(() => host.querySelector<HTMLFormElement>('form[role=search]')!.requestSubmit())
  }
  const states = () => Array.from(host.querySelectorAll('[data-result-state]'), node => node.getAttribute('data-result-state'))
  const result = (name: string) => host.querySelector(`[data-result="${name}"]`)?.textContent ?? null
  return { posted, render, click, enabled, reply, find, states, result, text: () => host.textContent ?? '', unmount: () => { root.unmount(); host.remove() } }
}

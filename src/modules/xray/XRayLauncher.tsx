import type { SiteAction } from '../../core/bridge/useSiteAction'
import { useState } from 'react'
import type { BrowserTab } from '../../core/bridge/bridge'
import { hasUrlVariant } from '../../../extension/protocol.js'

// Capture the exact address (including the variant) before a permission dialog can change focus.
export async function launchXray(tab: BrowserTab, layer?:string, allow?: (origin:string) => Promise<boolean>) {
  const current = await chrome.tabs.get(tab.id)
  const address = new URL(current.url ?? '')
  const variant = hasUrlVariant(address)
  address.search = ''
  address.hash = ''
  if (current.incognito || current.pendingUrl || current.windowId !== tab.windowId ||
      address.href !== tab.url || variant !== tab.hasQuery) throw new Error()
  if (allow && !await allow(address.origin)) return 'denied'
  const started = await chrome.runtime.sendMessage({ type: 'AXO_XRAY_LAUNCH', layer, id: tab.id,
    url: current.url, windowId: current.windowId })
  return started ? 'started' : 'unavailable'
}

export function XRayLauncher({ site, tab }: { site: SiteAction; tab?: BrowserTab }) {
  const [message, setMessage] = useState('')
  async function launch() {
    setMessage('')
    if (!tab) {
      document.querySelector<HTMLButtonElement>('.url-trigger')?.click()
      return
    }
    try {
      const result = await launchXray(tab, undefined, site.ask)
      if (result !== 'started') setMessage(result === 'denied' ? 'Přístup zamítnut' : 'Karta není dostupná.')
    } catch { setMessage('Karta není dostupná. Vyberte živou kartu v horní URL liště.') }
  }
  return <><button className="ui-button" disabled={site.status === 'asking'} onClick={() => void launch()}>Spustit X-Ray</button>
    {message && <p role="status">{message} {tab && <a className="underline" href={'#/inspector?tab=' + tab.id}>Inspector</a>}</p>}</>
}

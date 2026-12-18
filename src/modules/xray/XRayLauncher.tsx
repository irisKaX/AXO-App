import { useState } from 'react'
import type { BrowserTab } from '../../core/bridge/bridge'
import { openTabPanel } from '../../../extension/tabPanel.js'
import { hasUrlVariant } from '../../../extension/protocol.js'

export function XRayLauncher({ tab, layer, compact }: { tab?: BrowserTab; layer?:string; compact?:boolean }) {
  const [message, setMessage] = useState('')
  async function launch() {
    setMessage('')
    if (!tab) {
      document.querySelector<HTMLButtonElement>('.url-trigger')?.click()
      return
    }
    try {
      const current = await chrome.tabs.get(tab.id)
      const address = new URL(current.url ?? '')
      const variant = hasUrlVariant(address)
      address.search = ''
      address.hash = ''
      if (current.incognito || current.pendingUrl || current.windowId !== tab.windowId ||
          address.href !== tab.url || variant !== tab.hasQuery) throw new Error()
      await openTabPanel(tab.id)
      if (!await chrome.runtime.sendMessage({ type: 'AXO_XRAY_LAUNCH', layer, id: tab.id,
        url: current.url, windowId: current.windowId })) throw new Error()
    } catch { setMessage('Karta není dostupná. Vyberte živou kartu v horní URL liště.') }
  }
  return <><button className={compact ? 'db-primary' : 'ui-button'} onClick={() => void launch()}>Spustit X-Ray</button>
    {message && <p role="status">{message}</p>}</>
}

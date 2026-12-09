import { useRef, useState } from 'react'
import { isHostedApp } from '../../../extension/protocol.js'

export function XRayLauncher() {
  const dialog = useRef<HTMLDialogElement>(null)
  const [tabs, setTabs] = useState<chrome.tabs.Tab[]>([])
  const [error, setError] = useState('')
  async function choose() {
    setError('')
    const available = await chrome.tabs.query({currentWindow:true})
    setTabs(available.filter(t => t.id !== undefined && !t.incognito && !t.pendingUrl && t.url &&
      /^https?:\/\//.test(t.url) && !isHostedApp(t.url) && !new URL(t.url).username && !new URL(t.url).password))
    dialog.current?.showModal()
  }
  async function launch(tab: chrome.tabs.Tab) {
    try {
      await chrome.sidePanel.open({windowId:tab.windowId})
      if (!await chrome.runtime.sendMessage({type:'AXO_XRAY_LAUNCH',id:tab.id,url:tab.url})) throw new Error()
      dialog.current?.close()
    } catch { setError('Kartu nelze otevřít pro X-Ray.') }
  }
  return <><button className="nav-item border" onClick={() => void choose()}>Spustit X-Ray</button>
    <dialog className="url-dialog" ref={dialog} aria-label="Vybrat kartu pro X-Ray">
      <h3 className="font-semibold">Vybrat kartu pro X-Ray</h3>
      {tabs.map(t => <button key={t.id} className="nav-item w-full break-all" onClick={() => void launch(t)}>{t.title} · {new URL(t.url!).origin}{new URL(t.url!).pathname}</button>)}
      {!tabs.length && <p>V tomto okně není dostupná webová karta.</p>}
      {error && <p role="alert">{error}</p>}
      <button className="nav-item" onClick={() => dialog.current?.close()}>Zrušit</button>
    </dialog></>
}

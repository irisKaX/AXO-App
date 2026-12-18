import { useEffect, useRef, useState } from 'react'
import { HtmlEvidence } from '../inspector/HtmlEvidence'
import type { LiveTarget } from './locate'
import { NATIVE_APP } from '../../../extension/protocol.js'
import { colors, type Detail, type Layer } from './layers'

type Subject = { id: number; windowId: number; url: string }
export function XRayPanel({ subject }: { subject: Subject }) {
  const [active, setActive] = useState(false)
  const [layer, setLayer] = useState<Layer>()
  const [detail, setDetail] = useState<Detail & { target?: LiveTarget }>()
  const [message, setMessage] = useState('')
  const session = useRef<{ control: chrome.runtime.Port; document?: chrome.runtime.Port }>(undefined)
  function stop() {
    const current = session.current
    session.current = undefined
    current?.document?.disconnect()
    current?.control.disconnect()
    setActive(false)
    setLayer(undefined)
    setDetail(undefined)
  }
  function start(initial:Layer = 'Assets') {
    if (session.current) return
    const control = chrome.runtime.connect({name:'axo-xray-panel'})
    session.current = {control}
    setActive(true)
    setMessage('Načítání X-Ray…')
    control.onDisconnect.addListener(() => {
      void chrome.runtime.lastError
      if (session.current?.control === control) { stop(); setMessage('X-Ray není pro tuto kartu dostupný.') }
    })
    control.onMessage.addListener(({nonce,documentId}) => {
      if (session.current?.control !== control) return
      const view = chrome.tabs.connect(subject.id, {name:nonce, documentId})
      session.current.document = view
      view.onMessage.addListener(m => {
        if (session.current?.document !== view) return
        setLayer(m.layer)
        setDetail(m.detail)
        setMessage(m.status ?? (m.partial ? 'Částečná data' : ''))
      })
      view.onDisconnect.addListener(() => {
        const failed = chrome.runtime.lastError
        if (session.current?.document === view) {
          stop()
          setMessage(previous => failed ? 'X-Ray se odpojil.' : previous === 'Načítání X-Ray…' ? '' : previous)
        }
      })
    })
    control.postMessage({...subject, layer:initial})
  }
  useEffect(() => {
    let live = true
    async function take() {
      const armed = await chrome.runtime.sendMessage({type:'AXO_XRAY_TAKE', ...subject}).catch(() => false)
      if (live && typeof armed==='string' && Object.hasOwn(colors,armed)) start(armed as Layer)
    }
    function signal(m: {type?:string;id?:number}, sender: chrome.runtime.MessageSender) {
      if (!sender.tab && sender.id === chrome.runtime.id && m.type === 'AXO_XRAY_ARMED' && m.id === subject.id) void take()
    }
    chrome.runtime.onMessage.addListener(signal)
    void take()
    return () => { live = false; chrome.runtime.onMessage.removeListener(signal); stop() }
  }, [subject])
  useEffect(() => {
    function respond(m:{type?:string;id?:number}, sender:chrome.runtime.MessageSender, reply:(s:unknown)=>void) {
      if (!m || m.id !== subject.id || sender.id !== chrome.runtime.id || !sender.tab || sender.tab.incognito ||
        sender.frameId !== 0 || sender.url?.split(/[?#]/)[0] !== chrome.runtime.getURL(NATIVE_APP)) return
      if (m.type === 'AXO_XRAY_STATUS') reply(layer)
      if (m.type === 'AXO_XRAY_STOP') { stop(); reply(true) }
    }
    chrome.runtime.onMessage.addListener(respond)
    return () => chrome.runtime.onMessage.removeListener(respond)
  }, [layer,subject])
  const page = new URL(subject.url)
  page.hash = page.search = ''
  return <section aria-label="X-Ray" className="space-y-2">
    <button className="rounded border px-3 py-2" onClick={active ? () => { stop(); setMessage('') } : () => start()}>
      {active ? 'Vypnout X-Ray' : 'Spustit X-Ray'}</button>
    {layer && <p>Vrstva · {layer}</p>}
    {message && <p role="status">{message}</p>}
    {detail && <div className="widget break-words"><h2 className="font-semibold">{detail.label}</h2>
      <p>{detail.value || 'Hodnota nedostupná'}</p>{detail.fields.map(f => <p key={f}>{f}</p>)}
      {detail.value && <button className="underline" onClick={() => void navigator.clipboard.writeText(detail.value)
        .then(() => setMessage('Zkopírováno.'), () => setMessage('Kopírování se nezdařilo.'))}>Kopírovat hodnotu</button>}
      {detail.target && <HtmlEvidence key={detail.target.locator} target={detail.target}
        live={{ tabId: subject.id, url: page.href, locator: detail.target.locator }} />}
    </div>}
  </section>
}

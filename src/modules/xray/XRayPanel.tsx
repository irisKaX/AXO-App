import { useEffect, useRef, useState } from 'react'
import { HtmlEvidence } from '../inspector/HtmlEvidence'
import type { LiveTarget } from './locate'
import { names, type Detail, type Mode } from './layers'

type Subject = { id: number; windowId: number; url: string }
export function XRayPanel({ subject }: { subject: Subject }) {
  const [starting, setStarting] = useState(false)
  const [active, setActive] = useState(false)
  const [layer, setLayer] = useState<Mode>()
  const [detail, setDetail] = useState<Detail & { target?: LiveTarget }>()
  const [message, setMessage] = useState('')
  const session = useRef<{ control: chrome.runtime.Port }>(undefined)
  function stop() {
    const current = session.current
    session.current = undefined
    current?.control.disconnect()
    setStarting(false)
    setActive(false)
    setLayer(undefined)
    setDetail(undefined)
  }
  function start(follow = false) {
    if (session.current) stop()
    const control = chrome.runtime.connect({name:'axo-xray-panel'})
    session.current = {control}
    if (!follow) {
      setStarting(true)
      setMessage('Načítání X-Ray…')
    }
    let connected = false
    control.onDisconnect.addListener(() => {
      void chrome.runtime.lastError
      if (session.current?.control === control) { stop(); setMessage(connected || follow ? '' : 'X-Ray není pro tuto kartu dostupný.') }
    })
    control.onMessage.addListener(m => {
      if (session.current?.control !== control) return
      if (!m.layer) return
      connected = true
      setStarting(false)
      setActive(true)
      setLayer(m.layer)
      setDetail(m.detail)
      setMessage(m.status ?? (m.partial ? 'Částečná data' : ''))
    })
    control.postMessage({...subject, follow})
  }
  useEffect(() => {
    function signal(m: {type?:string;id?:number}, sender: chrome.runtime.MessageSender) {
      if (!sender.tab && sender.id === chrome.runtime.id && m.type === 'AXO_XRAY_ARMED' && m.id === subject.id) start(true)
    }
    start(true)
    chrome.runtime.onMessage.addListener(signal)
    return () => { chrome.runtime.onMessage.removeListener(signal); stop() }
  }, [subject])
  const page = new URL(subject.url)
  page.hash = page.search = ''
  return <section aria-label="X-Ray" className="space-y-2">
    <button className="rounded border px-3 py-2" disabled={starting} onClick={active ? () => {
      void chrome.runtime.sendMessage({type:'AXO_XRAY_STOP', id:subject.id})
      stop()
      setMessage('')
    } : () => start()}>
      {active ? 'Vypnout X-Ray' : 'Spustit X-Ray'}</button>
    {layer && <p>Vrstva · {names[layer]}</p>}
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

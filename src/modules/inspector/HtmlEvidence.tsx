import { useState } from 'react'
import { elementEvidence, linkMessages, locateHeading, messagesFor, type LiveSource, type LiveTarget } from '../xray/locate'

/**
 * #63: shared collapsed HTML evidence of one heading or link of the current analysis. The excerpt is read
 * from the live element only when opened, shown as plain text (never rendered as HTML) and not stored.
 * Without a live element (stored evidence, served HTML, URL without a tab) it says so instead.
 */
export function HtmlEvidence({ target, live }: { target?: LiveTarget; live?: LiveSource }) {
  const [state, setState] = useState<{ html?: string; message: string }>()
  const [loading, setLoading] = useState(false)
  async function load() {
    if (state || loading) return
    if (!live || !target) return setState({ message: 'HTML důkaz je dostupný jen pro aktuální analýzu otevřené karty v nativním AXO.' })
    setLoading(true)
    const { result, html } = await elementEvidence(live.tabId, live.url, target)
    setLoading(false)
    setState(html !== undefined ? { html, message: result === 'hidden' ? 'Prvek je na stránce skrytý.' : '' } : { message: messagesFor(target)[result] })
  }
  return <details className="text-sm" onToggle={event => { if (event.currentTarget.open) void load() }}>
    <summary className="cursor-pointer underline">HTML důkaz</summary>
    {loading && <p role="status">Načítání HTML ze stránky…</p>}
    {state?.message && <p role="status">{state.message}</p>}
    {state?.html !== undefined && <>
      <pre className="max-h-48 overflow-auto whitespace-pre-wrap border p-2 text-xs [overflow-wrap:anywhere]"><code>{state.html}</code></pre>
      <p className="text-xs">Výřez živého prvku, zkrácený; hodnoty parametrů, formulářů a citlivých atributů jsou skryty.</p>
    </>}
  </details>
}

/** #53: localization of one link occurrence on its live tab, with the same refusals as headings (#56). */
export function ShowOnPage({ target, live, label }: { target?: LiveTarget; live?: LiveSource; label: string }) {
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  if (!live) return null
  async function show() {
    if (!live || !target) return setStatus(linkMessages.changed)
    setBusy(true)
    setStatus('Hledání na stránce…')
    setStatus(messagesFor(target)[await locateHeading(live.tabId, live.url, target)])
    setBusy(false)
  }
  return <>
    <button type="button" className="underline disabled:opacity-50" disabled={busy} aria-label={'Ukázat na stránce ' + label} onClick={() => void show()}>Ukázat</button>
    {status && <span role="status">{status}</span>}
  </>
}

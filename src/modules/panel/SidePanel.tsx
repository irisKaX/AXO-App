import { collectionState, stateLabel } from '../../core/collector/coverage'
import { panelTabId } from '../../../extension/tabPanel.js'
import { hasUrlVariant } from '../../../extension/protocol.js'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { XRayPanel } from '../xray/XRayPanel'
import { AccessNotice } from '../../components/AccessNotice'
import { post, type BridgeEvent } from '../../core/bridge/bridge'
import { covers } from '../../core/bridge/siteAccess'
import { useBridge } from '../../core/bridge/useBridge'
import { captureOccurrences, collectRendered, readPage, recordFailure, type PageEvidence } from '../../core/collector/collector'
import { attemptText, channelOf, when } from '../../core/collector/freshness'
import { cmsAssets, isPageContent, pageContent } from '../../core/collector/relevance'
import { database } from '../../core/data/database'
import { finishPreferences } from '../../core/data/transfer'
import { pageAddress } from '../../core/data/identity'
import { isHostedApp } from '../../../extension/protocol.js'
import '../../styles.css'
import '@fontsource-variable/outfit'
import './side.css'

type Subject = { id: number; windowId: number; url: string; address: string; variant: boolean }

function subjectOf(tab?: chrome.tabs.Tab): Subject | undefined {
  if (!tab?.url || tab.id === undefined || tab.incognito || tab.pendingUrl || tab.status === 'loading' || isHostedApp(tab.url)) return
  const address = pageAddress(tab.url)
  if (!address) return
  const url = new URL(tab.url)
  if (url.username || url.password) return
  return { id: tab.id, windowId: tab.windowId, url: tab.url, address: address.href, variant: hasUrlVariant(url) }
}

function Panel() {
  const bridge = useBridge(null)
  const [subject, setSubject] = useState<Subject>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const generation = useRef(0)
  useEffect(() => {
    let closed = false
    let windowId: number | undefined
    const tabId = panelTabId(location.href)
    async function sync() {
      const current = ++generation.current
      setSubject(undefined)
      setLoading(true)
      try {
        const [tab] = await chrome.tabs.query({ currentWindow: true, active: true })
        if (closed || current !== generation.current) return
        windowId = tab?.windowId
        setSubject(tab?.id === tabId ? subjectOf(tab) : undefined)
        setError(false)
      } catch {
        if (!closed && current === generation.current) setError(true)
      } finally {
        if (!closed && current === generation.current) setLoading(false)
      }
    }
    const activated = (info: chrome.tabs.OnActivatedInfo) => {
      if (windowId === undefined || info.windowId === windowId) void sync()
    }
    const updated = (id: number, change: chrome.tabs.OnUpdatedInfo) => {
      if ((tabId === undefined || id === tabId) && (change.url || change.status)) void sync()
    }
    chrome.tabs.onActivated.addListener(activated)
    chrome.tabs.onUpdated.addListener(updated)
    void sync()
    return () => { closed = true; chrome.tabs.onActivated.removeListener(activated); chrome.tabs.onUpdated.removeListener(updated) }
  }, [])
  const revision = generation.current
  const allowed = subject && bridge.access.managed && covers(bridge.access, subject.url)
  return <main className="astra-panel space-y-3 p-4 text-sm">
    <h1 className="text-lg font-bold">AXO Side Panel</h1>
    {subject ? <>
      <a className="underline" target="_blank" rel="noopener noreferrer"
        href={chrome.runtime.getURL('app/index.html') + '#/inspector?tab=' + subject.id}>Page Inspector</a>
      <a className="ml-3 underline" target="_blank" rel="noopener noreferrer"
        href={chrome.runtime.getURL('app/index.html') + '#/preflight?tab=' + subject.id}>Preflight</a>
      <p className="break-all">{subject.address}{subject.variant && ' · varianta URL'}</p>
      {allowed && bridge.port
        ? <Evidence key={generation.current} subject={subject} port={bridge.port} valid={() => generation.current === revision} />
        : bridge.access.managed
          ? <AccessNotice key={subject.address} access={bridge.access} origins={[new URL(subject.url).origin]}>Pro tuto stránku povolte přístup k webu</AccessNotice>
          : <p role="status">AXO Data Bridge · {bridge.status.label}</p>}
    </> : <p role="status">{loading ? 'Načítání karty…' : error ? 'Aktivní kartu nelze načíst.' : 'Vyberte webovou stránku v tomto okně.'}</p>}
  </main>
}

function Evidence({ subject, port, valid }: { subject: Subject; port: chrome.runtime.Port; valid: () => boolean }) {
  const [evidence, setEvidence] = useState<PageEvidence>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [captured, setCaptured] = useState<number>()
  const pending = useRef<number | undefined>(undefined)
  useEffect(() => {
    let active = true
    let read = 0
    async function load() {
      const current = ++read
      const value = await readPage(subject.address)
      if (active && current === read) setEvidence(value)
    }
    void load().catch(() => { if (active) setError('Uloženou evidenci nelze načíst.') })
    async function receive(event: BridgeEvent) {
      if (event.type !== 'AXO_RESULT' || event.id !== pending.current) return
      pending.current = undefined
      try {
        const [tab] = await chrome.tabs.query({ windowId: subject.windowId, active: true })
        if (!active || !valid() || tab?.id !== subject.id || subjectOf(tab)?.url !== subject.url) return
        if ('error' in event.result) {
          setError(event.result.error)
          // The panel knows the exact tab address: the failure goes to its own channel (unknown variants: none).
          await recordFailure(subject.url, 'rendered-dom', event.result.error, Date.now(), channelOf(subject.url))
        } else if (pageAddress(event.result.data.url)?.href === subject.address && event.result.data.hasQuery === subject.variant) {
          const stored = await collectRendered(event.result.data, event.result.capturedAt)
          if (active && stored?.record.data?.collectedAt === event.result.capturedAt) setCaptured(event.result.capturedAt)
        }
        if (active) await load()
      } catch { if (active) setError('Obnovení evidence selhalo.') }
      finally { if (active) setBusy(false) }
    }
    port.onMessage.addListener(receive)
    return () => {
      active = false
      port.onMessage.removeListener(receive)
      try { post(port, { type: 'AXO_CANCEL' }) } catch { /* disconnected */ }
    }
  }, [subject, port])
  function refresh() {
    if (!valid() || pending.current !== undefined) return
    const id = Date.now()
    pending.current = id
    setBusy(true)
    setError('')
    try { post(port, { type: 'AXO_METADATA', id, source: { kind: 'tab', tabId: subject.id } }) }
    catch { pending.current = undefined; setBusy(false); setError('AXO Data Bridge je odpojen.') }
  }

  // Only the capture made for this exact tab context, in the channel of its exact address, is attributable.
  const records = evidence?.collections.filter(r => subject.variant
    ? r.channel === channelOf(subject.url) && r.method === 'rendered-dom' && captured !== undefined && r.data?.collectedAt === captured
    : r.channel === 'page')
  return <>
    <button className="ui-button" onClick={refresh} disabled={busy}>{busy ? 'Obnovování…' : 'Obnovit z karty'}</button>
    {error && <p role="alert">{error}</p>}
    {!evidence && !error && <p role="status">Načítání evidence…</p>}
    {records?.length === 0 && <p role="status">Pro tuto stránku zatím není dostupná evidence.</p>}
    {records?.map(record => {
      const d = record.data
      if (!d) return <p key={record.method}>Evidence není dostupná.</p>
      const attributed = captureOccurrences(evidence!, record, d)
      const { occurrencesAvailable } = attributed
      // Present the page content only; the complete evidence stays stored (#32).
      const occurrences = attributed.occurrences.filter(isPageContent)
      const { headings, links, components } = pageContent(d)
      const alts = d.alts ?? (occurrencesAvailable ? occurrences.filter(o => o.kind !== 'background').map(o => o.alt ?? 'Bez ALT') : undefined)
      const ids = new Set(occurrences.map(o => o.assetId))
      const images = evidence!.assets.filter(a => ids.has(a.id))
      const componentIds = cmsAssets(components)
      return <article className="widget space-y-3 break-words" key={record.method}>
        <h2 className="font-bold">Přehled · {record.method === 'rendered-dom' ? 'DOM' : 'HTML'}</h2>
        <p className="astra-panel-source">{record.current ? (record.method === 'rendered-dom' && captured === d.collectedAt ? 'Aktuální analýza karty' : 'Poslední uložený sběr · historie stránky') : 'Starší data'}
          {collectionState(d) !== 'complete' && ' · ' + stateLabel[collectionState(d)].toLocaleLowerCase('cs')}
          <time dateTime={new Date(d.collectedAt).toISOString()}>{new Date(d.collectedAt).toLocaleString('cs')}</time>
        </p>
        {!record.current && <p>{attemptText(record.attempt)}</p>}
        {record.lastComplete && <p>Poslední úplný sběr · {when(record.lastComplete.collectedAt)}</p>}
        <p>{d.title}</p>
        <details><summary>SEO</summary><dl>{[['Meta title', d.metaTitle], ['Description', d.description], ['Canonical', d.canonical],
          ...d.robots.map(r => [r.name, r.content]), ...headings.map(h => ['H' + h.level, h.text])].map(([label, value], i) =>
          <div key={i}><dt className="font-semibold">{label}</dt><dd>{value || '—'}</dd></div>)}</dl></details>
        <details><summary>Odkazy <b>{links.length}</b> <small>Webové odkazy v obsahu</small></summary><ul>{links.map((url, i) => <li key={i}>{url}</li>)}</ul></details>
        <details><summary>Obrázky <b>{d.contentImages ?? d.images ?? d.alts?.length ?? '—'}</b> <small>{d.contentImages !== undefined ? 'výskyty v obsahu' : d.images !== undefined ? 'výskyty celkem' : 'unikátní ALT'}</small></summary>{alts
          ? <ul>{alts.map((alt, i) => <li key={i}>{alt || 'Prázdný ALT'}</li>)}</ul> : <p>Výskyty obrázků pro tento sběr nejsou dostupné.</p>}</details>
        <details><summary>Assety{d.scope.includes('images') && occurrencesAvailable && <> <b>{images.length + componentIds.size}</b></>}</summary>{d.scope.includes('images')
          ? occurrencesAvailable ? <ul>{images.map(a => <li key={a.id}>{a.key}</li>)}</ul> : <p>Seznam assetů pro tento sběr není dostupný.</p>
          : <p>HTML sběr obrazové assety neposkytuje.</p>}
          {componentIds.size > 0 && <ul>{Array.from(componentIds, ([id, c]) =>
            <li key={id}>{id} · {c.type === 'module' ? 'sekce (modul)' : 'komponenta ' + (c.type ?? '—')} · výskytů {c.count}</li>)}</ul>}
        </details>
      </article>
    })}
    <XRayPanel subject={subject} />

  </>
}

const root = createRoot(document.getElementById('root')!)
root.render(<p role="status">Načítání panelu…</p>)
database().then(finishPreferences).then(() => root.render(<Panel />)).catch(() =>
  root.render(<p role="alert">Lokální data AXO nelze otevřít.</p>))

import { useEffect, useState } from 'react'
import { liveQuery } from 'dexie'
import { AccessNotice } from '../../components/AccessNotice'
import type { PageCaptureProps } from '../../components/PageCapture'
import type { PageMetadata } from '../../core/bridge/bridge'
import { covers, missingOrigins } from '../../core/bridge/siteAccess'
import { captureOccurrences, readPage, type PageEvidence } from '../../core/collector/collector'
import { cmsAssets, isPageContent, pageContent } from '../../core/collector/relevance'
import { pageAddress } from '../../core/data/identity'
import { StructuredData } from '../../tools/seo/StructuredData'
import { nativeApp } from '../../core/bridge/bridge'
import { InspectorHeadings } from './InspectorHeadings'
import { InspectorMetadata } from './InspectorMetadata'
import { InspectorSocial } from './InspectorSocial'

const sections = ['Overview', 'Metadata', 'Headings', 'Structured Data', 'Social', 'Links', 'Images', 'Assets', 'Components'] as const
type Section = typeof sections[number]
type Props = { detail: string | null; source: string | null; tabId?: number; page: PageCaptureProps; url: string; hasQuery?: boolean; analyze: () => void; onImageHost: (host: HTMLDivElement | null) => void }

export function PageInspector(props: Props) {
  const { page, url } = props
  const failure = page.capture && 'error' in page.capture ? page.capture : undefined
  const requiredOrigins = missingOrigins(page.access, failure?.access ? [url, failure.access] : [url])
  const allowed = url && page.connection.label === 'Connected' && covers(page.access, url)
  return <section aria-label="Page Inspector" className="space-y-4">
    <header className="flex items-center gap-4">
      <h1 className="text-xl font-semibold">Page Inspector</h1>
      <button className="nav-item border disabled:opacity-50" disabled={!allowed || page.reading}
        onClick={props.analyze}>{page.reading ? 'Probíhá analýza…' : 'Analyzovat'}</button>
      <a className="underline" href={'#/preflight' + (props.tabId === undefined ? '' : '?tab=' + props.tabId)}>Preflight</a>
    </header>
    {!url && <p>Vyberte webovou kartu nebo zadejte adresu v horní URL liště.</p>}
    {page.connection.label !== 'Connected' && <p role="status">AXO Data Bridge · {page.connection.label}</p>}
    {url && <AccessNotice access={page.access} origins={requiredOrigins}>Pro analýzu povolte přístup k webu</AccessNotice>}
    {failure && <p role="alert">{failure.error}</p>}
    {allowed && <InspectorEvidence key={JSON.stringify([props.tabId,url,props.hasQuery,props.detail,props.source])} {...props} />}
  </section>
}

function InspectorEvidence({ url, hasQuery, page, onImageHost, detail, source: initialSource, analyze, tabId }: Props) {
  // Older Preflight links name the Metadata section SEO.
  const [section, select] = useState<Section>(sections.find(s => s === (detail === 'SEO' ? 'Metadata' : detail)) ?? 'Overview')
  const [source, setSource] = useState(initialSource ?? 'latest')
  const [stored, setStored] = useState<PageEvidence>()
  const [error, setError] = useState(false)
  const result = page.capture && 'data' in page.capture ? page.capture : undefined
  const live = result?.data
  const address = live?.url ?? pageAddress(url)?.href
  useEffect(() => {
    if (!address) return
    // Dexie tracks reads across native awaits when the live query callback itself is async.
    const sub = liveQuery(async () => readPage(address)).subscribe({ next: setStored, error: () => setError(true) })
    return () => sub.unsubscribe()
  }, [address])
  // A tab list from an older bridge has no query flag. Only the explicit read identifies its channel.
  const plain = (live ? live.hasQuery : hasQuery) === false
  const records = stored?.url === address ? stored?.collections.filter(r => {
    if (!r.data) return false
    if (plain) return r.channel === 'page'
    return r.channel === 'variant' && r.method === 'rendered-dom' && result?.capturedAt === r.data.collectedAt
  }) ?? [] : []
  const capturedRecord = records.find(r => r.method === 'rendered-dom' && r.data?.collectedAt === result?.capturedAt)
  const choices = records.filter(r => r !== capturedRecord)
  const selected = choices.find(r => r.method === source)
  const currentLive = selected ? undefined : live
  const record = currentLive ? capturedRecord : selected ?? choices.find(r => r.method === 'rendered-dom') ?? choices[0]
  const saved = record?.data
  // Headings, links, images, assets and components of the page content only; evidence stays complete (#32).
  const collected = currentLive ?? saved
  const data = collected && pageContent(collected)
  const at = currentLive ? result!.capturedAt : saved?.collectedAt
  const count = currentLive?.images.filter(isPageContent).length ?? saved?.contentImages ?? saved?.images ?? saved?.alts?.length
  const attributed = stored && record && saved && saved.scope.includes('images') ? captureOccurrences(stored, record, saved) : undefined
  const occurrences = attributed?.occurrencesAvailable ? attributed.occurrences.filter(isPageContent) : undefined
  const ids = new Set(occurrences?.map(o => o.assetId))
  const assets = stored?.assets.filter(a => ids.has(a.id))
  const componentIds = cmsAssets(data?.components)
  const partial = currentLive ? currentLive.truncated !== false : saved?.reliability === 'partial'
  // #54: categories only once evidence exists; until then one clear state and the analysis action.
  if (!data || at === undefined) return <div className="widget max-w-xl space-y-3" data-inspector-state={error ? 'error' : !stored ? 'loading' : page.reading ? 'reading' : 'empty'}>
    {error ? <p role="alert">Uloženou evidenci nelze načíst. Novou analýzou ji můžete získat znovu.</p>
      : !stored ? <p role="status">Načítání uložené evidence…</p>
      : page.reading ? <p role="status">Probíhá analýza stránky…</p>
      : <><h2 className="text-lg font-semibold">Stránka zatím nebyla analyzována</h2>
        <p role="status">Pro tuto stránku není uložená evidence. Analýza přečte aktuální stav stránky a zpřístupní Overview a další kategorie.</p></>}
    {(error || stored) && !page.reading && <button className="nav-item border" onClick={analyze}>Analyzovat stránku</button>}
  </div>
  return <div className="grid items-start gap-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
    <nav aria-label="Sekce Page Inspectoru" className="flex flex-wrap gap-1 sm:flex-col">
      {sections.map(name => <button key={name} className="nav-item text-left" aria-current={section === name ? 'page' : undefined}
        onClick={() => select(name)}>{name}</button>)}
    </nav>
    <article className="widget min-w-0 space-y-3 break-words">
      <h2 className="text-lg font-semibold">{section}</h2>
      {choices.length + Number(Boolean(live)) > 1 && <label>Evidence <select className="border" value={currentLive ? 'latest' : record?.method}
        onChange={event => setSource(event.target.value)}>
        {live && <option value="latest">Aktuální analýza · DOM</option>}
        {choices.map(r => <option key={r.method} value={r.method}>Uložená · {r.method === 'served-html' ? 'HTML' : 'DOM'}</option>)}
      </select></label>}
      {error && <p role="alert">Uloženou evidenci nelze načíst.</p>}
        <p>{currentLive ? 'Aktuální analýza' : record?.current ? 'Poslední uložený sběr' : 'Starší evidence'} · {saved?.method === 'served-html' ? 'HTML' : 'DOM'} · {new Date(at).toLocaleString()} · {partial ? 'částečná data' : 'úplná data'}</p>
        {record && !record.current && <p>Poslední pokus · {record.attempt.outcome === 'failed' ? 'sběr selhal' : 'částečná data'}</p>}
        {section === 'Overview' && <><p className="font-semibold">{data.title}</p><p>{data.url}</p>
          <div className="flex flex-wrap gap-3">{(['Headings', 'Links', 'Images'] as const).map((name, i) =>
            <button className="underline" key={name} onClick={() => select(name)}>{name} · {[data.headings.length, data.links.length, count][i] ?? 'nedostupné'}</button>)}</div></>}
        {section === 'Metadata' && <InspectorMetadata data={data} method={currentLive ? 'rendered-dom' : saved?.method} />}
        {section === 'Headings' && <InspectorHeadings headings={data.headings} all={collected.headings}
          complete={collected.diagnostics?.incomplete ? !collected.diagnostics.incomplete.includes('headings') : !partial}
          locate={nativeApp && tabId !== undefined && currentLive?.headingLocator ? { tabId, url: data.url, locator: currentLive.headingLocator } : undefined} />}
        {section === 'Structured Data' && <StructuredData data={data} stored={!currentLive} />}
        {section === 'Social' && <InspectorSocial data={data} page={page} />}
        {section === 'Links' && <InspectorLinks data={data} />}
        {section === 'Images' && <>
          <p>Obrázky · {count ?? 'nedostupné'}</p>
          {currentLive ? <div ref={onImageHost} /> : saved?.alts ? <ul>{saved.alts.map((alt,i) => <li key={i}>ALT · {alt || 'prázdný'}</li>)}</ul>
            : occurrences ? <ul>{occurrences.map(o => <li key={o.position}>{assets?.find(a => a.id === o.assetId)?.url} · ALT {o.alt ?? 'chybí'} · {o.width ?? '?'} × {o.height ?? '?'} px</li>)}</ul>
            : <p>Výskyty obrázků pro tento sběr nejsou dostupné.</p>}
        </>}
        {section === 'Assets' && (occurrences && assets ? <><p>Assety · {assets.length + componentIds.size}</p><ul>{assets.map(a =>
          <li key={a.id}><details>
            <summary>{a.key} · {a.identity === 'real' ? 'ID ze zdroje' : 'odvozená URL'} · {a.identitySource}</summary>
            <ul>{occurrences.filter(o => o.assetId === a.id).map(o =>
              <li key={o.ordinal}>Výskyt {o.ordinal + 1} · {o.kind === 'background' ? 'pozadí CSS' : 'ALT ' + (o.alt ?? 'chybí')}</li>)}</ul>
          </details></li>)}</ul></>
          : <p>Seznam assetů pro tento sběr není dostupný.</p>)}
        {section === 'Assets' && <CmsComponents components={data.components} ids={componentIds} />}
        {section === 'Components' && (data.components?.length ? <ul>{data.components.map((c,i) =>
          <li key={i}>{c.type} · {c.id ?? 'ID nedostupné'} · {c.kind} · {c.source}{c.kind === 'derived' ? ' · odvozeno AXO, není CMS ID' : ''}{c.tracking && c.source !== 'tracking-id' ? ' · tracking ' + c.tracking + ' (není CMS ID)' : ''}{c.reference ? ' · načítá obsah ' + c.reference + ' (odkaz)' : ''}</li>)}</ul> : <p>{data.components && !partial ? 'Ve sběru nejsou rozpoznané komponenty.' : 'Evidence komponent není pro tento sběr dostupná.'}</p>)}
    </article>
  </div>
}

function InspectorLinks({ data }: { data: Pick<PageMetadata, 'url'|'links'|'linkDetails'> }) {
  const [filter, setFilter] = useState('')
  const origin = new URL(data.url).origin
  const links = data.links.map((url,i) => ({ url, details: data.linkDetails?.[i] }))
    .filter(({ url, details }) => (url + ' ' + (details?.anchor ?? '')).toLowerCase().includes(filter.toLowerCase()))
  return <><label>Filtrovat odkazy <input className="border px-2" value={filter} onChange={e => setFilter(e.target.value)} /></label>
    {!data.linkDetails && <p>Text a atributy odkazů nejsou v této evidenci dostupné.</p>}
    {[true, false].map(internal => <div key={String(internal)}><h3 className="font-semibold">{internal ? 'Interní' : 'Externí'} odkazy</h3>
      <ul>{links.filter(l => (new URL(l.url).origin === origin) === internal).map(({ url, details },i) =>
        <li key={i}>{url} {details?.anchor} {details?.rel && 'rel=' + details.rel} {details?.target && 'target=' + details.target}</li>)}</ul>
    </div>)}</>
}

/** Real CMS IDs of components and sections (#30); derived identities stay in Components. Occurrences per ID. */
function CmsComponents({ components, ids }: { components?: PageMetadata['components']; ids: ReturnType<typeof cmsAssets> }) {
  if (!components) return <p>Evidence CMS ID komponent není pro tento sběr dostupná.</p>
  const own = components.find(c => c.type === 'page' && c.kind === 'real')
  // Components exist only under a domain adapter; the page's own ID only where its rules document one (#30).
  const page = <p>ID stránky v CMS · {own ? own.id + ' · ID ze zdroje · ' + own.source : 've sběru nedostupné'}</p>
  if (!ids.size) return <>{page}<p>Komponenty ani sekce nenesou ve sběru skutečné CMS ID.</p></>
  return <>{page}<p>CMS ID komponent a sekcí · {ids.size}</p><ul>{Array.from(ids, ([id, c]) =>
    <li key={id}>{id} · {c.type === 'module' ? 'sekce (modul)' : 'komponenta ' + (c.type ?? '—')} · ID ze zdroje · {c.source}{c.count > 1 ? ' · výskytů ' + c.count : ''}</li>)}</ul></>
}

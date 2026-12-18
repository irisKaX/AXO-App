import type { SiteAction } from '../../core/bridge/useSiteAction'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { liveQuery } from 'dexie'
import { AccessNotice } from '../../components/AccessNotice'
import { PageContext } from '../../components/PageContext'
import { Screen } from '../../components/shell/Screen'
import type { PageCaptureProps } from '../../components/PageCapture'
import { nativeApp, type BrowserTab, type PageMetadata } from '../../core/bridge/bridge'
import { covers, missingOrigins } from '../../core/bridge/siteAccess'
import { captureOccurrences, readPage, type Collection, type PageEvidence } from '../../core/collector/collector'
import { cmsAssets, isPageContent, pageContent } from '../../core/collector/relevance'
import { robotsState } from '../../core/collector/profile'
import { webWorkspaceImages } from '../../core/data/imageWorkspace'
import { pageAddress } from '../../core/data/identity'
import { StructuredData } from '../../tools/seo/StructuredData'
import { XRayLauncher } from '../xray/XRayLauncher'
import { Offers, useOfferReport } from '../preflight/Offers'
import { Responsive, idle, type State as RenderState } from '../preflight/Responsive'
import { schema } from '../preflight/schema'
import { InspectorComponents, InspectorAssets } from './InspectorComponents'
import { InspectorHeadings } from './InspectorHeadings'
import { InspectorLinks } from './InspectorLinks'
import { InspectorMetadata, LengthMeter } from './InspectorMetadata'
import { InspectorSocial } from './InspectorSocial'
import { linkRows } from './linkAnalysis'
import { guides } from './metadataRules'
import { labels, sectionOf, sections, type Section } from './sections'

type Props = {
  site: SiteAction
  revision?: string | null; detail: string | null; item?: string | null; source: string | null; tabId?: number; tab?: BrowserTab; page: PageCaptureProps
  url: string; hasQuery?: boolean; analyze: () => void; onImageHost: (host: HTMLDivElement | null) => void; responsive: RenderState
}

export function PageInspector(props: Props) {
  const { page, url } = props
  const [refresh, setRefresh] = useState(false)
  const failure = page.capture && 'error' in page.capture ? page.capture : undefined
  const requiredOrigins = missingOrigins(page.access, url && failure?.access && new URL(failure.access).origin !== new URL(url).origin ? [failure.access] : [])
  const allowed = url && page.connection.label === 'Connected' && covers(page.access, url)
  const live = page.capture && 'data' in page.capture ? page.capture.data : undefined
  // #94 I1: one context bar; the Data Bridge status stays quiet while connected.
  // #103: template D. The title band carries the module and its actions; the page context opens the content panel.
  const context = <PageContext title={allowed ? live?.title : undefined} address={pageAddress(url)?.href ?? url}
    notice={<>
      <p role="status" className={'text-xs' + (page.connection.label === 'Connected' ? ' text-muted-foreground' : ' font-medium')}>AXO Data Bridge · {page.connection.label}
        {'version' in page.connection && ' · v' + page.connection.version}</p>
      {url && <AccessNotice key={JSON.stringify([props.tabId,url,failure?.access])} onGranted={props.analyze} access={page.access} origins={requiredOrigins}>Přesměrování vede na další web</AccessNotice>}
      {failure && <p role="alert">{failure.error}</p>}
    </>} />
  return <Screen title="Page Inspector" description="Fakta o vybrané stránce: metadata, struktura, odkazy, obrázky a nabídky" data-detail={props.detail}
    actions={<>
      <button className="ui-button ui-button-primary" disabled={!url || page.connection.label !== 'Connected' || page.reading || props.site.status === 'asking'}
        onClick={() => { setRefresh(true); props.analyze() }}>{page.reading ? 'Probíhá analýza…' : 'Analyzovat'}</button>
      <a className="ui-button" href={'#/preflight' + (props.tabId === undefined ? '' : '?tab=' + props.tabId)}>Preflight</a>
      {props.tab && <XRayLauncher site={props.site} tab={props.tab} />}
    </>}>
    {allowed ? <InspectorEvidence key={JSON.stringify([props.tabId,url,props.hasQuery,props.detail,props.item,props.source,props.revision,refresh])} {...props}
      context={context} revision={refresh ? null : props.revision} source={refresh ? null : props.source} />
      : <Single>{context}</Single>}
  </Screen>
}

/** #103 template A for the states before a section list exists: one panel with the page context on top. */
function Single({ children }: { children: ReactNode }) {
  return <div className="layout-single"><div className="panel space-y-4">{children}</div></div>
}

function InspectorEvidence({ url, hasQuery, page, onImageHost, detail, item, source: initialSource, revision, analyze, tabId, responsive, context }: Props & { context: ReactNode }) {
  const [section, choose] = useState<Section>(sectionOf(detail))
  const [linked, unlink] = useState(item ?? undefined)
  const select = (next: Section) => { unlink(undefined); choose(next) }
  const [source, setSource] = useState(initialSource ?? 'latest')
  const [pinned, pin] = useState(Boolean(revision))
  const [stored, setStored] = useState<PageEvidence>()
  const [error, setError] = useState(false)
  const result = page.capture && 'data' in page.capture ? page.capture : undefined
  const live = result?.data
  // Only an explicit Detail on a live X-Ray port authorizes a fresh read. A bookmark cannot replay it.
  const token = nativeApp && linked?.startsWith('xray:') ? linked.slice(5) : undefined
  const [handoff, setHandoff] = useState<'waiting'|'reading'|'expired'>('waiting')
  useEffect(() => {
    if (!token || !tabId || page.capture || page.reading) return
    let cancelled = false
    queueMicrotask(() => {
      if (cancelled) return
      void chrome.runtime.sendMessage({type:'AXO_XRAY_CONSUME', token, id:tabId, section:detail}).catch(() => false).then(ok => {
        if (cancelled) return
        setHandoff(ok ? 'reading' : 'expired')
        if (ok) analyze()
      })
    })
    return () => { cancelled = true }
  }, [token,tabId,url,detail])
  const address = live?.url ?? pageAddress(url)?.href
  useEffect(() => {
    if (!address) return
    // Dexie tracks reads across native awaits when the live query callback itself is async.
    const sub = liveQuery(async () => readPage(address)).subscribe({ next: setStored, error: () => setError(true) })
    return () => sub.unsubscribe()
  }, [address])
  if (token && !page.capture && (handoff === 'waiting' || (handoff === 'reading' && page.selected))) return <Single>{context}<p role="status">Ověřuji výskyt z X-Ray…</p></Single>
  const fromXray = token && live?.xray?.token === token && handoff === 'reading' ? live.xray.item : undefined
  const notice = token && !fromXray && <p role="status">Přesný výskyt z X-Ray se nepodařilo ověřit. Sekce {labels[section]} je bez výběru prvku.</p>
  // A tab list from an older bridge has no query flag. Only the explicit read identifies its channel.
  const plain = (live ? live.hasQuery : hasQuery) === false
  const records = stored?.url === address ? stored?.collections.filter(r => {
    if (!r.data || (r.data.finalUrl && !covers(page.access, r.data.finalUrl))) return false
    if (plain) return r.channel === 'page'
    return r.channel === 'variant' && r.method === 'rendered-dom' && result?.capturedAt === r.data.collectedAt
  }) ?? [] : []
  const capturedRecord = records.find(r => r.method === 'rendered-dom' && r.data?.collectedAt === result?.capturedAt)
  const choices = records.filter(r => r !== capturedRecord || (pinned && source === 'rendered-dom'))
  const selected = choices.find(r => r.method === source)
  const currentLive = selected ? undefined : live
  const record = currentLive ? capturedRecord : selected ?? choices.find(r => r.method === 'rendered-dom') ?? choices[0]
  const saved = record?.data
  const collected = currentLive ?? saved
  const at = currentLive ? result!.capturedAt : saved?.collectedAt
  // A Preflight deep link refers to one capture, even if a newer record arrived between screens.
  if (pinned && (String(at) !== revision || (source === 'snapshot' ? !currentLive : saved?.method !== source || !!currentLive))) {
    if (source !== 'snapshot' && !stored && !error) return <Single>{context}<p role="status">Načítání uložené evidence…</p></Single>
    return <Single>{context}<div className="space-y-3">
      <p role="status">Původní snímek Preflightu už není dostupný.</p>
      <button className="ui-button" onClick={() => pin(false)}>Přejít na dostupnou evidenci</button>
    </div></Single>
  }
  // #54: categories only once evidence exists; until then one clear state and the analysis action.
  if (!collected || at === undefined) return <Single>{context}{notice}<div className="max-w-xl space-y-3" data-inspector-state={error ? 'error' : !stored ? 'loading' : page.reading ? 'reading' : 'empty'}>
    {error ? <p role="alert">Uloženou evidenci nelze načíst. Novou analýzou ji můžete získat znovu.</p>
      : !stored ? <p role="status">Načítání uložené evidence…</p>
      : page.reading ? <p role="status">Probíhá analýza stránky…</p>
      : <><h2 className="text-lg font-semibold">Stránka zatím nebyla analyzována</h2>
        <p role="status">Pro tuto stránku není uložená evidence. Analýza přečte aktuální stav stránky a zpřístupní Přehled a další sekce.</p></>}
    {(error || stored) && !page.reading && <button className="ui-button" onClick={analyze}>Analyzovat stránku</button>}
  </div></Single>
  const evidence = <>{notice}
    {choices.length + Number(Boolean(live)) > 1 && <label className="mr-3">Evidence <select className="ui-field" value={currentLive ? 'latest' : record?.method}
      onChange={event => { pin(false); unlink(undefined); setSource(event.target.value) }}>
      {live && <option value="latest">Aktuální analýza · DOM</option>}
      {choices.map(r => <option key={r.method} value={r.method}>Uložená · {r.method === 'served-html' ? 'HTML' : 'DOM'}</option>)}
    </select></label>}
    <span data-captured={at}>{currentLive ? 'Aktuální analýza' : record?.current ? 'Poslední uložený sběr' : 'Starší evidence'} · {saved?.method === 'served-html' && !currentLive ? 'HTML ze serveru' : 'DOM'} · {new Date(at).toLocaleString('cs')} · {(currentLive ? currentLive.truncated !== false : saved?.reliability === 'partial') ? 'částečná data' : 'úplná data'}</span>
    {record && !record.current && <span> · poslední pokus · {record.attempt.outcome === 'failed' ? 'sběr selhal' : 'částečná data'}</span>}
  </>
  // #94 P3: the item of a Preflight finding belongs to the section it was linked from and to the pinned capture only.
  return <Profile {...{ collected, currentLive, saved, stored, record, at, source, section, select, evidence, error, tabId, page, onImageHost, context }}
    item={pinned ? linked : currentLive ? fromXray : undefined}
    xrayImages={!!token && section === 'Images'}
    responsive={currentLive && nativeApp ? responsive : idle} />
}

type StoredRecord = PageEvidence['collections'][number]
function Profile({ collected, currentLive, saved, stored, record, at, source, section, select, evidence, error, tabId, page, onImageHost, responsive, item, context, xrayImages }: {
  xrayImages: boolean; item?: string; context: ReactNode; collected: Collection | PageMetadata; currentLive?: PageMetadata; saved?: Collection
  stored?: PageEvidence; record?: StoredRecord; at: number; source: string; section: Section; select: (s: Section) => void; evidence: ReactNode
  error: boolean; tabId?: number; page: PageCaptureProps; onImageHost: (host: HTMLDivElement | null) => void; responsive: RenderState
}) {
  // Headings, links, images, assets and components of the page content only; evidence stays complete (#32).
  const data = pageContent(collected)
  const partial = currentLive ? currentLive.truncated !== false : saved?.reliability === 'partial'
  const complete = !partial
  const report = useMemo(() => schema(collected.structured ?? []), [collected.structured])
  const timing = useOfferReport(collected, report, complete, 'Live Web')
  const attributed = stored && record && saved && saved.scope.includes('images') ? captureOccurrences(stored, record, saved) : undefined
  const occurrences = attributed?.occurrencesAvailable ? attributed.occurrences.filter(isPageContent) : undefined
  const ids = new Set(occurrences?.map(o => o.assetId))
  const assets = stored?.assets.filter(a => ids.has(a.id))
  const componentIds = cmsAssets(data.components)
  // #94 B2/I13: each number names what it counts and the same number appears in the overview and in its section.
  const links = linkRows(collected)
  const web = currentLive ? webWorkspaceImages(currentLive) : undefined
  const images = web ? { unique: web.length, occurrences: web.reduce((n, i) => n + i.occurrences.length, 0),
    noAlt: web.filter(i => i.occurrences.some(o => o.kind !== 'background' && o.alt === null)).length,
    noAltOccurrences: web.flatMap(i => i.occurrences).filter(o => o.kind !== 'background' && o.alt === null).length }
    : { unique: assets?.length ?? saved?.contentImages ?? saved?.images, occurrences: occurrences?.length,
      noAlt: occurrences && new Set(occurrences.filter(o => o.kind !== 'background' && o.alt == null).map(o => o.assetId)).size,
      noAltOccurrences: occurrences?.filter(o => o.kind !== 'background' && o.alt == null).length }
  const cards = collected.offerCards
  const visibleCards = cards?.filter(c => c.visible).length
  const counts: Partial<Record<Section, number | undefined>> = {
    Headings: collected.headings.length, Links: links.length, Images: images.unique, Offers: cards || timing.amounts.length ? timing.amounts.length : undefined,
    'Structured Data': collected.structured.length, Social: collected.openGraph.length,
    Display: responsive.frames.length || undefined, Assets: occurrences && assets ? assets.length + componentIds.size : undefined,
    Components: data.components?.length,
  }
  const locate = (locator?: string) => nativeApp && tabId !== undefined && locator ? { tabId, url: data.url, locator } : undefined
  const headingsComplete = collected.diagnostics?.incomplete ? !collected.diagnostics.incomplete.includes('headings') : complete
  const robots = robotsState(collected.robots, 'robotsHeader' in collected ? collected.robotsHeader : undefined,
    collected.diagnostics?.incomplete ? !collected.diagnostics.incomplete.includes('robots') : complete)
  const canonical = pageAddress(collected.canonical)
  const pageId = data.components?.find(c => c.type === 'page' && c.kind === 'real')
  const level = (n: number) => collected.headings.filter(h => h.level === n).length
  const h1 = collected.headings.filter(h => h.level === 1 && isPageContent(h))
  const tile = (target: Section, body: ReactNode) => <li><button className="widget flex h-full w-full flex-col items-stretch justify-start gap-1 text-left hover:border-primary focus-visible:outline-2"
    aria-label={labels[target] + ' · otevřít sekci'} onClick={() => select(target)}>
    <span className="block font-semibold">{labels[target]}</span>{body}</button></li>
  const fact = (label: string, value: ReactNode) => <span className="block text-sm"><span className="text-muted-foreground">{label} · </span>{value}</span>
  // #103 review: the filters stick to the top of the list only while the rows keep enough room below them.
  // In a small or zoomed window they scroll away with the content, so rows and focused controls stay readable.
  const scrollArea = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const area = scrollArea.current
    if (!area) return
    const filtersOf = () => area.querySelector<HTMLElement>('.inspector-filters')
    const update = () => {
      const filters = filtersOf()
      const room = area.clientHeight, height = filters?.offsetHeight ?? 0
      const fits = !!filters && getComputedStyle(area).overflowY !== 'visible' && room - height >= Math.max(160, room / 2)
      area.toggleAttribute('data-sticky-filters', fits)
      area.style.setProperty('--filters-h', (fits ? height : 0) + 'px')
    }
    const resize = new ResizeObserver(update)
    const follow = () => { const filters = filtersOf(); if (filters) resize.observe(filters); update() }
    // Images arrive later through a portal; the filters may appear after the first render.
    const changes = new MutationObserver(follow)
    resize.observe(area)
    changes.observe(area, { childList: true, subtree: true })
    follow()
    return () => { resize.disconnect(); changes.disconnect() }
  }, [section])
  // #94 P3: move to the linked occurrence once its section has rendered it (images arrive through a portal).
  useEffect(() => {
    if (!item) return
    const selector = item.startsWith('field:') ? '[data-field="' + CSS.escape(item.slice(6)) + '"]'
      : item.startsWith('heading:') ? '[data-heading-index="' + CSS.escape(item.slice(8)) + '"]' : '[data-item="' + CSS.escape(item) + '"]'
    let frame = 0, tries = 0
    let highlighted: HTMLElement | undefined
    const find = () => {
      const element = document.querySelector<HTMLElement>('[data-inspector-section] ' + selector)
      if (!element) { if (++tries < 60) frame = requestAnimationFrame(find); return }
      highlighted = element
      if (item.startsWith('image:')) {
        for (let group = element.closest('details'); group; group = group.parentElement?.closest('details') ?? null) group.open = true
      }
      element.setAttribute('data-linked', '')
      if (!element.hasAttribute('tabindex')) element.tabIndex = -1
      element.scrollIntoView({ block: 'center' })
      element.focus({ preventScroll: true })
    }
    find()
    return () => { cancelAnimationFrame(frame); highlighted?.removeAttribute('data-linked') }
  }, [item])
  // #103 template D: the 240 px section navigation and one content panel that scrolls on its own.
  return <div className="layout-nav">
      {/* #94 I2: on narrow screens a horizontal strip, in the 240 px column a list. */}
      <nav aria-label="Sekce Page Inspectoru" className="panel inspector-nav flex min-w-0 gap-1">
        {sections.map(name => <button key={name} data-section={name} className="nav-item flex shrink-0 items-center justify-between gap-2 whitespace-nowrap text-left"
          aria-current={section === name ? 'page' : undefined} onClick={() => select(name)}>
          {labels[name]}{counts[name] !== undefined && <span className="text-xs text-muted-foreground">{counts[name]}</span>}</button>)}
      </nav>
      {/* #103: page context, evidence and the section title stay; only the section's own content scrolls. */}
      <div className="panel inspector-content" data-inspector-content="">
      {context}
      <div className="text-sm" data-evidence-line="">{evidence}{error && <p role="alert">Uloženou evidenci nelze načíst.</p>}</div>
      <article className="inspector-section min-w-0 border-t border-border pt-4 break-words" data-inspector-section={section}>
        <h2 className="text-lg font-semibold">{labels[section]}</h2>
        {/* Each section keeps its own scroll: a new section opens at its start, a Preflight link then moves to its item. */}
        <div key={section} ref={scrollArea} className="inspector-scroll space-y-3" data-inspector-scroll="">
        {section === 'Overview' && <>
          <p className="text-sm">Fakta o stránce z vybrané evidence. Hodnocení připravenosti k publikaci dělá Preflight.</p>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-overview="">
            {tile('Metadata', <>
              {fact('Title', collected.title || 'neuveden')}
              <LengthMeter compact={false} label="Title" value={collected.title} guide={guides.title} />
              {fact('Description', collected.description ? collected.description.length + ' znaků' : 'neuvedena')}
              {fact('Canonical', !collected.canonical ? 'neuveden' : !canonical ? 'neplatná adresa' : canonical.href === pageAddress(collected.url)?.href ? 'tato adresa' : 'jiná adresa')}
              {fact('Robots', [robots.index, robots.follow].map(d => d === 'unknown' ? 'nezjištěno' : d).join(', '))}
              {fact('ID stránky v CMS', pageId?.id ?? 've sběru nedostupné')}
            </>)}
            {tile('Headings', <>
              {fact('H1 v obsahu', h1.length ? h1.length + ' · ' + h1[0].text : headingsComplete ? 'žádný' : 'nezjištěno (částečná data)')}
              {fact('Úrovně', [1,2,3,4,5,6].map(n => 'H' + n + ' ' + level(n)).join(' · '))}
              {!headingsComplete && fact('Sběr', 'částečný')}
            </>)}
            {tile('Links', <>
              {fact('Odkazy na stránce', links.length)}
              {fact('V obsahu stránky', links.filter(r => isPageContent(r.detail)).length)}
              {fact('CTA odkazy', links.filter(r => r.detail?.cta).length)}
            </>)}
            {tile('Images', <>
              {fact('Unikátní obrázky v obsahu', images.unique ?? 'nedostupné')}
              {fact('Výskyty', images.occurrences ?? 'nedostupné')}
              {fact('Unikátní bez atributu ALT', images.noAlt === undefined ? 'nedostupné' : images.noAlt + ' (výskyty · ' + images.noAltOccurrences + ')')}
            </>)}
            {tile('Offers', cards ? <>
              {fact('Viditelné karty nabídek', visibleCards)}
              {fact('Nabídky s cenou ve strukturovaných datech', timing.amounts.length)}
            </> : fact('Karty nabídek', 'tento zdroj je nesbírá'))}
            {tile('Structured Data', <>
              {fact('Bloky JSON-LD', collected.structured.length)}
              {fact('Typy', [...report.counts.keys()].slice(0, 4).join(', ') || 'žádné')}
            </>)}
            {tile('Social', <>
              {fact('Značky Open Graph', collected.openGraph.length)}
              {fact('og:image', (() => { const t = collected.openGraph.find(p => p.name.trim().toLowerCase() === 'og:image'); return !t ? 'neuveden' : t.invalid ? 'uveden · není absolutní webová adresa' : 'uveden' })())}
            </>)}
            {tile('Display', <>
              {fact('Meta viewport', collected.diagnostics?.viewport || 'neuveden')}
              {fact('Náhledy šířek', responsive.frames.length ? responsive.frames.length + ' v této relaci' : 'nepořízeny')}
            </>)}
            {tile('Components', <>
              {fact('Komponenty', data.components ? data.components.length : 'nedostupné')}
              {fact('Skutečná CMS ID', componentIds.size)}
            </>)}
          </ul>
          <p><a className="underline" href={'#/preflight' + (tabId === undefined ? '' : '?tab=' + tabId)}>Zkontrolovat připravenost v Preflightu</a></p>
        </>}
        {section === 'Metadata' && <InspectorMetadata data={collected} method={currentLive ? 'rendered-dom' : saved?.method} complete={complete} evidence={currentLive?.metaEvidence} />}
        {section === 'Headings' && <InspectorHeadings headings={collected.headings} complete={headingsComplete} item={item}
          locate={locate(currentLive?.headingLocator)} />}
        {section === 'Links' && <InspectorLinks key={JSON.stringify([source,at])} data={collected} live={locate(currentLive?.linkLocator)} item={item} />}
        {section === 'Images' && <>
          {currentLive ? <div data-web-images="" data-xray={item?.startsWith('image:') ? item.slice(6) : xrayImages ? '' : undefined} data-filter={item?.startsWith('image:') ? 'all' : item?.startsWith('filter:') ? item.slice(7) : undefined} {...(item?.startsWith('filter:') ? { 'data-item': item, 'data-scope': 'all' } : {})} ref={onImageHost} /> : <>
            <p>Unikátní obrázky v obsahu stránky · {images.unique ?? 'nedostupné'}</p>
            {saved?.alts ? <ul>{saved.alts.map((alt,i) => <li key={i}>ALT · {alt || 'prázdný'}</li>)}</ul>
              : occurrences ? <ul>{occurrences.map(o => <li key={o.position}>{assets?.find(a => a.id === o.assetId)?.url} · ALT {o.alt ?? 'chybí'} · {o.width ?? '?'} × {o.height ?? '?'} px</li>)}</ul>
              : <p>Výskyty obrázků pro tento sběr nejsou dostupné.</p>}
          </>}
        </>}
        {section === 'Offers' && (cards?.length || timing.amounts.length
          ? <Offers data={collected} timing={timing} neutral item={item} />
          : <p>{cards ? 'Na stránce nejsou rozpoznané karty nabídek ani ceny ve strukturovaných datech.' : 'Tento zdroj neobsahuje sběr karet nabídek. Ceny získáte analýzou otevřené stránky.'}</p>)}
        {section === 'Structured Data' && <StructuredData key={at} data={data} stored={!currentLive} complete={complete} onOffers={() => select('Offers')} />}
        {section === 'Social' && <InspectorSocial data={data} page={page} />}
        {section === 'Display' && <>
          <p className="text-sm">Náhledy šířek patří k této analýze a relaci; AXO je neukládá. Pořízené náhledy uvidíte i v Preflightu.</p>
          <Responsive diagnostics={collected.diagnostics} state={responsive} />
        </>}
        {section === 'Assets' && <InspectorAssets assets={assets} occurrences={occurrences} components={data.components} ids={componentIds} />}
        {section === 'Components' && <InspectorComponents components={data.components} complete={complete} />}
        </div>
      </article>
      </div>
  </div>
}

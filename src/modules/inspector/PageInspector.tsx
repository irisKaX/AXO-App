import { collectionState, stateLabel, covered, scopeRows } from '../../core/collector/coverage'
import type { SiteAction } from '../../core/bridge/useSiteAction'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { liveQuery } from 'dexie'
import { History, ListChecks, RefreshCw, LoaderCircle } from 'lucide-react'
import { InspectorStart, InspectorNav } from './InspectorChrome'
import './studio.css'
import { AnalysisHistory, type Visit } from './AnalysisHistory'
import { AccessNotice } from '../../components/AccessNotice'
import { PageContext } from '../../components/PageContext'
import { Screen } from '../../components/shell/Screen'
import type { PageCaptureProps } from '../../components/PageCapture'
import { nativeApp, type BridgePort, type BrowserTab, type PageMetadata } from '../../core/bridge/bridge'
import { covers, missingOrigins } from '../../core/bridge/siteAccess'
import { captureOccurrences, readPage, type Collection, type PageEvidence } from '../../core/collector/collector'
import { cmsAssets, isPageContent, pageContent } from '../../core/collector/relevance'
import { robotsState } from '../../core/collector/profile'
import { webWorkspaceImages } from '../../core/data/imageWorkspace'
import { pageAddress } from '../../core/data/identity'
import { InspectorStructured } from './InspectorStructured'
import { XRayLauncher } from '../xray/XRayLauncher'
import { PeriodNotice } from '../preflight/ProfileCard'
import type { DashboardResult } from '../preflight/dashboardResult'
import { useOfferReport } from '../preflight/Offers'
import { InspectorOffers } from './InspectorOffers'
import { InspectorDisplay } from './InspectorDisplay'
import { idle, type State as RenderState } from '../preflight/Responsive'
import { schema } from '../preflight/schema'
import { InspectorAssets } from './InspectorComponents'
import { InspectorOverview, topTypes } from './InspectorOverview'
import { SummaryContext } from './summary'
import { InspectorHeadings } from './InspectorHeadings'
import { InspectorLinks } from './InspectorLinks'
import { InspectorMetadata } from './InspectorMetadata'
import { InspectorSocial } from './InspectorSocial'
import { InspectorStoredImages } from './InspectorStoredImages'
import { linkRows } from './linkAnalysis'
import { labels, sectionOf, type Section } from './sections'

type Props = {
  historyVisit: boolean
  onHistory: Visit
  site: SiteAction
  restored?: DashboardResult
  revision?: string | null; detail: string | null; item?: string | null; source: string | null; tabId?: number; tab?: BrowserTab; page: PageCaptureProps
  url: string; hasQuery?: boolean; analyze: () => void; onImageHost: (host: HTMLDivElement | null) => void; responsive: RenderState
  /** #94 I7: Quick Tools "Obrázky z webu" open the Inspector image gallery without the section navigation. */
  gallery?: boolean
  /** #94 I8: port for an on-demand screenshot of a product card in the live tab; absent where screenshots are unavailable. */
  screenshots?: BridgePort
}

export function PageInspector(props: Props) {
  const { page, url } = props
  const [refresh, setRefresh] = useState(false)
  const [browsing, browse] = useState(false)
  const chooseVisit: Visit = (address, at, repeat) => {
    setRefresh(false)
    browse(false)
    props.onHistory(address, at, repeat)
  }
  const failure = page.capture && 'error' in page.capture ? page.capture : undefined
  const requiredOrigins = missingOrigins(page.access, url && failure?.access && new URL(failure.access).origin !== new URL(url).origin ? [failure.access] : [])
  const allowed = url && page.connection.label === 'Connected' && covers(page.access, url)
  // The global page control owns the URL. Include a local context only for recoverable problems.
  const address = pageAddress(url)?.href ?? url
  const attention = (url && requiredOrigins.length > 0) || failure || page.connection.label !== 'Connected'
  const context = attention ? <PageContext address={address}
    notice={<>
      {page.connection.label !== 'Connected' && <p role="status" className="text-xs font-medium">AXO Data Bridge · {page.connection.label}</p>}
      {url && <AccessNotice key={JSON.stringify([props.tabId,url,failure?.access])} onGranted={props.analyze} access={page.access} origins={requiredOrigins}>Přesměrování vede na další web</AccessNotice>}
      {failure && <p role="alert">{failure.error}</p>}
    </>} /> : null
  const busy = page.reading || props.site.status === 'asking'
  const launch = () => { browse(false); setRefresh(true); props.analyze() }
  const screen = (body: ReactNode, start = false) => <Screen title={props.gallery ? 'Obrázky z webu' : 'Page Inspector'} label="Page Inspector" data-detail={props.detail}
    data-inspector={props.gallery ? undefined : 'studio'}
    actions={<>
      {!props.gallery && !start && <button className="ui-button" onClick={() => browse(true)}><History size={16}/>Historie</button>}
      {(!start || props.gallery) && <button className="ui-button ui-button-primary" data-inspect="" disabled={!url || page.connection.label !== 'Connected' || busy}
        onClick={launch}>{busy ? <LoaderCircle className="spin" size={16}/> : <RefreshCw size={15}/>}{page.reading ? 'Probíhá analýza…' : 'Analyzovat'}</button>}
      <a className="ui-button" href={'#/preflight' + (props.tabId === undefined ? '' : '?tab=' + props.tabId)}><ListChecks size={17}/>Preflight</a>
      {props.tab && <XRayLauncher site={props.site} tab={props.tab} />}
    </>}>
    {body}
  </Screen>
  const start = (notice?: ReactNode, loading = false) => screen(props.gallery
    ? <Single>{context}{notice}<p>{url ? 'Spusťte analýzu pro vybranou stránku.' : 'Vyberte webovou kartu nebo zadejte adresu v horní URL liště.'}</p></Single>
    : <InspectorStart history={!busy && !loading && <AnalysisHistory key={props.hasQuery ? 'variant' : 'plain'} page={page} url={address}
        variant={!!props.hasQuery} visit={chooseVisit}
        resume={browsing && allowed ? () => browse(false) : undefined} />} {...{ context, notice, loading, launch, url, allowed: !!allowed }} site={props.site} page={page} />, true)
  if (!allowed || (browsing && !busy)) return start()
  return <InspectorEvidence key={JSON.stringify([props.tabId,url,props.hasQuery,props.detail,props.item,props.source,props.revision,refresh])} {...props}
    screen={screen} start={start} context={context} revision={refresh ? null : props.revision} source={refresh ? null : props.source} />
}

/** #103 template A for the states before a section list exists: one panel with the page context on top. */
function Single({ children }: { children: ReactNode }) {
  return <div className="layout-single"><div className="panel space-y-4" data-inspector-single="">{children}</div></div>
}

function InspectorEvidence({ historyVisit, screen, start, restored, url, hasQuery, page, onImageHost, gallery, detail, item, source: initialSource, revision, analyze, tabId, responsive, context, screenshots }: Props & { context: ReactNode
  screen: (body: ReactNode) => ReactNode
  start: (notice?: ReactNode, loading?: boolean) => ReactNode
}) {
  const [section, choose] = useState<Section>(sectionOf(detail))
  const [linked, unlink] = useState(item ?? undefined)
  const [focus, setFocus] = useState<string>()
  const select = (next: Section, target?: string) => {
    unlink(undefined)
    setFocus(target)
    choose(next)
  }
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
  if (token && !page.capture && (handoff === 'waiting' || (handoff === 'reading' && page.selected))) return start(<p role="status">Ověřuji výskyt z X-Ray…</p>, true)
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
  // Evidence in IndexedDB is not consent to open an old result. A normal entry
  // always starts at the analysis desk. Deep links and active reads retain context.
  if (!live && !gallery && !pinned && !detail && !initialSource) return start(undefined, false)
  // A Preflight deep link refers to one capture, even if a newer record arrived between screens.
  if (pinned && (String(at) !== revision || (source === 'snapshot' ? !currentLive : saved?.method !== source || !!currentLive))) {
    if (source !== 'snapshot' && !stored && !error) return start(undefined, true)
    return screen(<Single>{context}<div className="space-y-3">
      <p role="status">{historyVisit ? 'Tuto analýzu už nahradila novější data nebo jí vypršela platnost.' : 'Původní snímek Preflightu už není dostupný.'}</p>
      <button className="ui-button" onClick={() => pin(false)}>Přejít na dostupnou evidenci</button>
    </div></Single>)
  }
  // #54: categories only once evidence exists; until then one clear state and the analysis action.
  if (!collected || at === undefined || (page.reading && !gallery)) return start(<>{notice}
    {error && <p role="alert">Uloženou evidenci nelze načíst. Novou analýzou ji můžete získat znovu.</p>}
  </>, !stored && !error)
  const state = collectionState(collected)
  const evidence = <>{notice}
    {choices.length + Number(Boolean(live)) > 1 && <label className="mr-3">Evidence <select className="ui-field" value={currentLive ? 'latest' : record?.method}
      onChange={event => { pin(false); unlink(undefined); setFocus(undefined); setSource(event.target.value) }}>
      {live && <option value="latest">Aktuální analýza · DOM</option>}
      {choices.map(r => <option key={r.method} value={r.method}>Uložená · {r.method === 'served-html' ? 'HTML' : 'DOM'}</option>)}
    </select></label>}
    <span className="astra-origin" data-captured={at} data-current={currentLive ? state === 'complete' ? 'live' : 'partial' : 'saved'}>{currentLive ? 'Aktuální analýza' : record?.current ? 'Poslední uložený sběr' : 'Starší evidence'}
      <time dateTime={new Date(at).toISOString()}>{new Date(at).toLocaleString('cs')}</time>
      <span>{saved?.method === 'served-html' && !currentLive ? 'HTML ze serveru' : 'DOM'}</span>
      <span>{stateLabel[state].toLocaleLowerCase('cs')}</span></span>
    {!currentLive && restored?.source === saved?.method && restored?.at === at && restored.evaluatedAt !== undefined &&
      (section === 'Offers' || section === 'Structured Data') && <span> · ceny k {new Date(restored.evaluatedAt).toLocaleString('cs')}<PeriodNotice at={restored.changeAt} /></span>}
    {record && !record.current && <span> · poslední pokus · {record.attempt.outcome === 'failed' ? 'sběr selhal' : 'částečná data'}</span>}
  </>
  // #94 P3: the item of a Preflight finding belongs to the section it was linked from and to the pinned capture only.
  return screen(<Profile restored={restored?.at === at && restored.source === (currentLive ? 'snapshot' : saved?.method) ? restored : undefined} {...{ collected, currentLive, saved, stored, record, at, source, section, select, evidence, error, tabId, page, onImageHost, context, gallery }} analyze={() => { pin(false); unlink(undefined); setFocus(undefined); setSource('latest'); analyze() }}
    item={focus ?? (pinned ? linked : currentLive ? fromXray : undefined)}
    xrayImages={!!token && section === 'Images'}
    responsive={currentLive && nativeApp ? responsive : idle} screenshots={currentLive ? screenshots : undefined} />)
}

type StoredRecord = PageEvidence['collections'][number]
function Profile({ restored, collected, currentLive, saved, stored, record, at, source, section, select, evidence, error, tabId, page, onImageHost, responsive, item, context, gallery, screenshots, xrayImages, analyze }: {
  restored?: DashboardResult
  xrayImages: boolean; analyze?: () => void
  screenshots?: BridgePort
  gallery?: boolean; item?: string; context: ReactNode; collected: Collection | PageMetadata; currentLive?: PageMetadata; saved?: Collection
  stored?: PageEvidence; record?: StoredRecord; at: number; source: string; section: Section; select: (s: Section, target?: string) => void; evidence: ReactNode
  error: boolean; tabId?: number; page: PageCaptureProps; onImageHost: (host: HTMLDivElement | null) => void; responsive: RenderState
}) {
  // Headings, links, images, assets and components of the page content only; evidence stays complete (#32).
  const data = pageContent(collected)
  const complete = collectionState(collected) === 'complete'
  const scope = scopeRows(collected.diagnostics)
  const limits = scope.filter(r => r.state === 'partial')
  const report = useMemo(() => schema(collected.structured ?? []), [collected.structured])
  const timing = useOfferReport(collected, report, complete, restored?.profile ?? 'Live Web', currentLive ? undefined : restored?.evaluatedAt)
  const attributed = stored && record && saved && saved.scope.includes('images') ? captureOccurrences(stored, record, saved) : undefined
  const occurrences = attributed?.occurrencesAvailable ? attributed.occurrences.filter(isPageContent) : undefined
  const ids = new Set(occurrences?.map(o => o.assetId))
  const assets = stored?.assets.filter(a => ids.has(a.id))
  const componentIds = cmsAssets(data.components)
  // #94 B2/I13: each number names what it counts and the same number appears in the overview and in its section.
  const links = useMemo(() => linkRows(collected), [collected])
  const web = useMemo(() => currentLive ? webWorkspaceImages(currentLive) : undefined, [currentLive])
  const images = web ? { unit: web.some(i => !i.sourceUrl) ? "Skupiny" : "Různé URL", unique: web.length, occurrences: web.reduce((n, i) => n + i.occurrences.length, 0),
    noAlt: web.filter(i => i.occurrences.some(o => o.kind !== 'background' && o.alt === null)).length,
    noAltOccurrences: web.flatMap(i => i.occurrences).filter(o => o.kind !== 'background' && o.alt === null).length }
    : { unit: 'Assety', unique: occurrences ? assets?.length : undefined, occurrences: occurrences?.length ?? saved?.contentImages,
      noAlt: occurrences && new Set(occurrences.filter(o => o.kind !== 'background' && o.alt == null).map(o => o.assetId)).size,
      noAltOccurrences: occurrences?.filter(o => o.kind !== 'background' && o.alt == null).length }
  const cards = collected.offerCards
  const counts: Partial<Record<Section, number | undefined>> = {
    Headings: collected.headings.length, Links: links.length, Images: images.unique, Offers: cards || timing.amounts.length ? timing.amounts.length : undefined,
    'Structured Data': collected.structured.length, Social: collected.openGraph.length,
    Display: responsive.frames.length || undefined, Assets: occurrences && assets ? assets.length + componentIds.size : undefined,
  }
  const locate = (locator?: string) => nativeApp && tabId !== undefined && locator ? { tabId, url: data.url, locator } : undefined
  const headingsComplete = covered(collected.diagnostics,'headings')
  const robots = robotsState(collected.robots, 'robotsHeader' in collected ? collected.robotsHeader : undefined,
    covered(collected.diagnostics,'robots'))
  const pageId = data.components?.find(c => c.type === 'page' && c.kind === 'real')
  // #103 review: the filters stick to the top of the list only while the rows keep enough room below them.
  // In a small or zoomed window they scroll away with the content, so rows and focused controls stay readable.
  const scrollArea = useRef<HTMLDivElement>(null)
  const [summary, setSummary] = useState<ReactNode>('')
  useEffect(() => {
    const area = scrollArea.current
    if (!area) return
    const filtersOf = () => area.querySelector<HTMLElement>('.inspector-filters')
    let lastCard: HTMLElement | null = null
    const update = () => {
      const filters = filtersOf()
      const room = area.clientHeight, height = filters?.offsetHeight ?? 0
      // The final row can gain a caption or a file size after its preview loads.
      // Keep space for the actual card, the grid gutter and the panel padding.
      const cardRoom = lastCard ? lastCard.offsetHeight + 8 + 20 + 16 : 0
      // In the short-window layout main scrolls as one. A second tab stop
      // on its full-height child would put the focus ring outside the window.
      const independent = getComputedStyle(area).overflowY !== 'visible'
      area.tabIndex = independent ? 0 : -1
      const fits = !!filters && independent && room - height >= Math.max(160, room / 2, cardRoom)
      area.toggleAttribute('data-sticky-filters', fits)
      area.style.setProperty('--filters-h', (fits ? height : 0) + 'px')
    }
    const resize = new ResizeObserver(update)
    const follow = () => {
      const filters = filtersOf()
      if (filters) resize.observe(filters)
      const card = area.querySelector<HTMLElement>('.image-grid > .image-card:last-child')
      if (card !== lastCard) {
        if (lastCard) resize.unobserve(lastCard)
        lastCard = card
        if (card) resize.observe(card)
      }
      update()
    }
    // Images arrive later through a portal; the filters may appear after the first render.
    const changes = new MutationObserver(follow)
    resize.observe(area)
    changes.observe(area, { childList: true, subtree: true })
    follow()
    return () => { resize.disconnect(); changes.disconnect() }
  }, [section])
  // #94 P3: move to the linked occurrence once its section has rendered it (images arrive through a portal).
  useEffect(() => {
    if (!item || item === 'content:noAlt') return
    const selector = item.startsWith('field:') ? '[data-field="' + CSS.escape(item.slice(6)) + '"]'
      : item.startsWith('heading:') ? '[data-heading-index="' + CSS.escape(item.slice(8)) + '"]' : '[data-item="' + CSS.escape(item) + '"]'
    let frame = 0, tries = 0
    let highlighted: HTMLElement | undefined
    const find = () => {
      const element = document.querySelector<HTMLElement>('[data-inspector-section] ' + selector)
      if (!element) { if (++tries < 60) frame = requestAnimationFrame(find); return }
      highlighted = element
      element.setAttribute('data-linked', '')
      if (!element.hasAttribute('tabindex')) element.tabIndex = -1
      element.scrollIntoView({ block: 'center' })
      element.focus({ preventScroll: true })
    }
    find()
    return () => { cancelAnimationFrame(frame); highlighted?.removeAttribute('data-linked') }
  }, [item])
  // #103 template D: the 240 px section navigation and one content panel that scrolls on its own.
  return <div className={gallery ? 'layout-single' : 'layout-nav pi-studio'} data-image-tool={gallery ? '' : undefined}>
      {!gallery && <InspectorNav {...{ counts, section, select }} imageUnit={images.unit} />}
      {/* The context and title stay above the independent section scroller. */}
      <div className="panel inspector-content" data-inspector-content="">
      {context}
      <article className="inspector-section min-w-0 break-words" data-inspector-section={section}>
        <header className="inspector-section-head">
          <div className="pi-section-label flex min-w-0 flex-wrap items-baseline gap-x-3"><h2 className="text-lg font-semibold">{labels[section]}</h2>
            {summary && <span className="text-xs text-muted-foreground" data-section-summary="">{summary}</span>}</div>
          <div className="text-xs text-muted-foreground" data-evidence-line="">{evidence}{error && <p role="alert">Uloženou evidenci nelze načíst.</p>}</div>
        </header>
        {(!currentLive || tabId === undefined) && ['Links','Headings','Display','Images','Assets','Offers'].includes(section) &&
          <div className="astra-limited" role="status">
            <span>{currentLive ? 'Dočasná karta se po načtení zavřela.' : 'Uložená data nemají vazbu na živé prvky.'}
              {' '}{tabId === undefined ? 'Pro práci s prvky vyberte otevřenou kartu a analyzujte ji.' : 'Pro práci s prvky spusťte analýzu této karty.'}</span>
            <button type="button" className="ui-button ui-button-sm" onClick={tabId === undefined
              ? () => document.querySelector<HTMLButtonElement>('.app-header .url-trigger')?.click() : analyze}>
              {tabId === undefined ? 'Vybrat kartu' : 'Analyzovat kartu'}</button>
          </div>}
        {/* Each section keeps its own scroll: a new section opens at its start, a Preflight link then moves to its item. */}
        <SummaryContext.Provider value={setSummary}>
        <div key={section} ref={scrollArea} className="inspector-scroll space-y-3" data-inspector-scroll="" tabIndex={0} aria-label={labels[section]}>
        {section === 'Overview' && <details className="text-xs" data-coverage="">
          <summary className="cursor-pointer">Rozsah sběru{limits.length > 0 && ' · ' + limits.map(r => r.text).join(' / ')}</summary>
          {scope.map(row => <p key={row.area}>{row.text}</p>)}
          {record && !record.current && record.attempt.coverage && <><b>Novější neúplný pokus</b>
            {scopeRows(record.attempt).filter(r => r.state === 'partial').map(row => <p key={row.area}>{row.text}</p>)}</>}
        </details>}
        {section !== 'Overview' && limits.length > 0 && <p className="text-xs" data-coverage="">{limits.map(r => r.text).join(' / ')}</p>}
        {section === 'Overview' && <InspectorOverview access={page.access} collected={collected} robots={robots} pageId={pageId?.id} headingsComplete={headingsComplete}
          links={links} images={{ ...images, thumbnails: web?.filter(i => i.sourceUrl && i.occurrences.some(o => o.kind !== 'background'))
            .slice(0, 3).map(i => ({ url: i.sourceUrl!, alt: '' })) ?? [] }}
          cards={cards} timing={timing} live={!!currentLive} types={topTypes(collected.structured)} frames={responsive.frames} busy={responsive.busy}
          assets={occurrences && assets ? { images: assets.length, components: componentIds.size } : undefined} select={select} />}
        {section === 'Metadata' && <InspectorMetadata data={collected} method={currentLive ? 'rendered-dom' : saved?.method} evidence={currentLive?.metaEvidence} />}
        {section === 'Headings' && <InspectorHeadings headings={collected.headings} complete={headingsComplete} item={item}
          locate={locate(currentLive?.headingLocator)} />}
        {section === 'Links' && <InspectorLinks key={JSON.stringify([source,at])} data={collected} rows={links} live={locate(currentLive?.linkLocator)} item={item} />}
        {section === 'Images' && <>
          {currentLive ? <div data-web-images=""
              data-scope={item?.startsWith('image:') || item?.startsWith('filter:') ? 'all' : undefined}
              data-xray={item?.startsWith('image:') ? item.slice(6) : xrayImages ? '' : undefined}
              data-filter={item === 'content:noAlt' ? 'noAlt' : item?.startsWith('image:') ? 'all' : item?.startsWith('filter:') ? item.slice(7) : undefined}
              {...(item?.startsWith('filter:') ? { 'data-item': item } : {})} ref={onImageHost} />
            // #94 Iris 18. 12.: a stored capture keeps its gallery; it says what was stored and what a new analysis adds.
            : occurrences && assets ? <InspectorStoredImages total={saved?.images} urlCount={saved?.contentImageUrls} assets={assets} occurrences={occurrences} at={at} analyze={analyze} reading={page.reading} />
            : <div className="stored-note" role="note" data-stored-images=""><div className="space-y-1 text-sm">
              <p><b className="font-semibold">{saved?.alts ? 'Uložené HTML ze serveru obsahuje jen ALT texty obrázků' : 'Jednotlivé obrázky tento sběr neuložil'}</b></p>
              <p className="text-muted-foreground">Výskyty v obsahu · {saved?.contentImages ?? 'nedostupné'} · unikátní URL · {saved?.contentImageUrls ?? 'nedostupné'}. Galerii s náhledy, rozměry a výskyty získáte novou analýzou otevřené stránky.</p>
              {saved?.alts && <ul className="list-inside list-disc pt-1">{saved.alts.map((alt,i) => <li key={i}>ALT · {alt || 'prázdný'}</li>)}</ul>}
              {analyze && <button type="button" className="ui-button ui-button-sm mt-2" disabled={page.reading} onClick={analyze}>Analyzovat znovu</button>}
            </div></div>}
        </>}
        {section === 'Offers' && (cards?.length || timing.amounts.length
          ? <InspectorOffers data={collected} timing={timing} item={item ?? undefined} screenshots={screenshots} />
          : <p>{cards ? 'V prověřené části nejsou doložené karty nabídek ani ceny ve strukturovaných datech.' : 'Tento zdroj neobsahuje sběr karet nabídek. Ceny získáte analýzou otevřené stránky.'}</p>)}
        {section === 'Structured Data' && <InspectorStructured key={at} data={collected} stored={!currentLive} graph={report} timing={timing} onOffers={() => select('Offers')} />}
        {section === 'Social' && <InspectorSocial data={data} page={page} />}
        {section === 'Display' && <InspectorDisplay diagnostics={collected.diagnostics} state={responsive} />}
        {section === 'Assets' && <InspectorAssets assets={assets} occurrences={occurrences} components={data.components} linking={data.imageComponents === true} ids={componentIds} previews={web?.flatMap(i => i.sourceUrl ?? [])} />}
        </div>
        </SummaryContext.Provider>
      </article>
      </div>
  </div>
}

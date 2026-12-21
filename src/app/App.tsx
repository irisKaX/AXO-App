import { useCallback, useState, useEffect } from 'react'
import { nativeApp, type PageSelection } from '../core/bridge/bridge'
import { useColorBridge } from '../core/bridge/colorBridge'
import { useCurrentPage } from '../core/page/useCurrentPage'
import { useDashboardTools } from './dashboardTools'
import { Dashboard } from '../modules/dashboard/Dashboard'
import { pageAddress } from '../core/data/identity'
import type { DashboardResult } from '../modules/preflight/dashboardResult'
import { Preflight } from '../modules/preflight/Preflight'
import { PageInspector } from '../modules/inspector/PageInspector'
import { Settings } from '../modules/settings/Settings'
import { Workspace } from '../modules/workspace/Workspace'
import { XRayScreen } from '../modules/xray/XRayScreen'
import { Screen } from '../components/shell/Screen'
import type { SearchIndex } from '../tools/search/siteSearch'
import { AppShell } from './AppShell'
import { ToolScreens } from './ToolScreens'
import { navigate, useRoute } from './routes'
import { useResponsive } from '../modules/preflight/Responsive'
import { supports } from '../core/bridge/capabilities'
import { useSiteAction } from '../core/bridge/useSiteAction'
import { covers } from '../core/bridge/siteAccess'

export function App() {
  const tools = useDashboardTools()
  const route = useRoute()
  // Old bookmarks retain the tool’s live refresh after an explicit URL selection.
  const inspecting = (!route.legacy && route.section === '/inspector') || route.section === '/preflight'
  const selectOnly = nativeApp && (route.section === '/dashboard' || route.section === '/xray' || route.section === '/settings')
  const { selectPage, clear, analyze, configurationKey, selectedTab, tabId, subjectTab, hasQuery, tabs, port, url, indexStatus, page: current } = useCurrentPage(inspecting, route.inspectorTab, selectOnly)
  const site = useSiteAction(current.access, url, selectedTab, configurationKey, port)
  const page = { ...current, pendingPage: current.pendingPage && { url, analyze: inspect } }
  // A visit is an in-session choice, unlike a shareable deep link from Preflight.
  // Never leave a stale revision (or an analysed URL) in the address bar.
  const [visit, setVisit] = useState<{address: string; at: string}>()
  const historyAt = !route.detail && !route.revision && !route.source && hasQuery === false && visit &&
    pageAddress(url)?.href === visit.address ? visit.at : undefined
  const revision = historyAt ?? route.revision
  const [checking, setChecking] = useState<string>()
  const preflightRead = checking === configurationKey && page.selected
  async function check() {
    if (!site.allowed && !await site.ask()) return false
    setChecking(configurationKey)
    analyze()
    return true
  }
  async function inspect() {
    if (!site.allowed && !await site.ask()) return false
    setChecking(undefined)
    setRestore(undefined)
    setVisit(undefined)
    analyze()
    return true
  }
  const [results,setResults] = useState<DashboardResult[]>([])
  const [restore,setRestore] = useState<DashboardResult>()
  const [reportKey, setReportKey] = useState<string>()
  const reportResult=useCallback((result:DashboardResult)=>{
    setChecking(undefined)
    setReportKey(configurationKey)
    setResults(list=>[result,...list.filter(r=>r.url!==result.url)].slice(0,6))
  },[configurationKey])
  // The navigation intent is consumed once. Do not apply a historic configuration on another visit.
  useEffect(() => {
    if (route.section === '/preflight') setRestore(undefined)
    if (route.section !== '/inspector' || route.legacy) setVisit(undefined)
  }, [route.section, route.legacy])
  const colorBridge = useColorBridge(port)
  const [imageHost, setImageHost] = useState<HTMLDivElement | null>(null)
  const [colorAction, setColorAction] = useState<HTMLDivElement | null>(null)
  const [dashboardSearch, setDashboardSearch] = useState<{ query: string }>()
  const [searchIndex, setSearchIndex] = useState<SearchIndex>({ status: 'loading' })
  // #94 I11: responsive renders of the current live capture, shared by Preflight and Inspector for this session only.
  // A new capture, tab, grant or port gives a new key, which cancels a running capture and drops the renders.
  const live = page.capture && 'data' in page.capture ? page.capture : undefined
  // Resume only the identical subject and revision. Never infer a live check from a redacted URL.
  const resume = restore ?? (!preflightRead && reportKey === configurationKey ? results[0] : undefined)
  const restored = resume && resume.url === pageAddress(url)?.href &&
    (resume.source === 'snapshot' ? resume.at === live?.capturedAt : hasQuery === false && (!!restore || !live))
    ? resume : undefined
  const renderable = nativeApp && tabId !== undefined && !!live?.imageCapture && page.access.managed && covers(page.access, live.data.url)
    && supports(page.connection, 'responsive')
  const responsive = useResponsive(renderable ? port : undefined,
    renderable ? JSON.stringify([live.imageCapture, tabId, page.access]) : undefined)

  function searchFromDashboard(query: string) {
    setDashboardSearch({ query })
    navigate('/tools/search')
  }

  function fromHistory(address: string, at: number, repeat: boolean) {
    if (!covers(page.access, address)) return
    // A masked query must never be treated as the plain URL.
    const match = (tab: typeof selectedTab) => tab?.url === address && tab.hasQuery === false
    const target = match(selectedTab) ? selectedTab : tabs.find(match)
    setChecking(undefined)
    setRestore(undefined)
    const source: PageSelection = target ? { kind: 'tab', tabId: target.id } : { kind: 'url', url: address }
    selectPage(source, repeat)
    const params = new URLSearchParams()
    if (target) params.set('tab', String(target.id))
    setVisit(repeat ? undefined : {address, at: String(at)})
    window.location.hash = '/inspector' + (params.size ? '?' + params : '')
  }

  function onSelectPage(source: PageSelection) {
    setVisit(undefined)
    setRestore(undefined)
    setChecking(undefined)
    selectPage(source)
    if (inspecting) {
      window.location.hash = route.section + (source.kind === 'tab' ? '?tab=' + source.tabId : '')
    } else if (route.section === '/dashboard' && !nativeApp) navigate('/inspector')
  }

  return (
    <AppShell site={site} colorBridge={colorBridge} colorAction={colorAction} route={route} url={url} tabs={tabs}
      subjectTab={subjectTab} selectedTab={selectedTab} access={page.access} connection={page.connection} reading={!!page.reading}
      onSelectPage={onSelectPage} indexStatus={indexStatus}>
      {route.section === '/dashboard' && <Dashboard {...{site,tools,results,setRestore,selectedTab,selectPage:onSelectPage,url,hasQuery,page,analyze:inspect,check,preflightRead,searchIndex}} onSearch={searchFromDashboard} />}
      {(route.section === '/preflight' || preflightRead) &&
        <Preflight key={configurationKey} reportResult={reportResult} background={route.section !== '/preflight'}
          restored={restored} {...{url,hasQuery,tabId,page,port,responsive}} analyze={check} tab={selectedTab} />}
      {route.section === '/inspector' && <PageInspector onHistory={fromHistory} restored={restored} site={site} key={revision} detail={historyAt ? 'Overview' : route.detail} item={route.item}
        historyVisit={!!historyAt} source={historyAt ? 'rendered-dom' : route.source} revision={revision} tabId={tabId} tab={selectedTab} onImageHost={setImageHost} url={url} hasQuery={hasQuery} page={page} analyze={inspect} responsive={responsive}
        gallery={route.legacy === 'Images'} screenshots={nativeApp && supports(page.connection, 'screenshots') ? port : undefined} />}
      {route.section === '/xray' && <XRayScreen site={site} tab={selectedTab} />}
      {route.section === '/workspace' && <Workspace />}
      {route.section === '/settings' && <Screen title="Nastavení" label="Nastavení AXO">
        <Settings connection={page.connection} access={page.access} tools={tools} origin={site.origin} clearCache={() => {
          clear()
          setChecking(undefined)
          setRestore(undefined)
          setResults([])
          tools.setPdf(undefined)
          tools.clearPreview()
        }} /></Screen>}
      <ToolScreens tools={tools} sourceTab={tabId} imageHost={imageHost} route={route} page={page} url={url} port={port} analyze={inspect} colorAction={setColorAction}
        dashboardSearch={dashboardSearch} onIndexChange={setSearchIndex} />
    </AppShell>
  )
}

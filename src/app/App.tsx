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
import { covers } from '../core/bridge/siteAccess'

export function App() {
  const tools = useDashboardTools()
  const route = useRoute()
  // Old bookmarks retain the tool’s live refresh after an explicit URL selection.
  const inspecting = (!route.legacy && route.section === '/inspector') || route.section === '/preflight'
  const selectOnly = nativeApp && (route.section === '/dashboard' || route.section === '/xray')
  const { selectPage, analyze, configurationKey, selectedTab, tabId, hasQuery, tabs, port, url, indexStatus, page } = useCurrentPage(inspecting, route.inspectorTab, selectOnly)
  const [checking, setChecking] = useState<string>()
  const preflightRead = checking === configurationKey && page.selected
  function check() {
    setChecking(configurationKey)
    analyze()
  }
  function inspect() {
    setChecking(undefined)
    setRestore(undefined)
    analyze()
  }
  const [results,setResults] = useState<DashboardResult[]>([])
  const [restore,setRestore] = useState<DashboardResult>()
  const reportResult=useCallback((result:DashboardResult)=>{
    setChecking(undefined)
    setResults(list=>[result,...list.filter(r=>r.url!==result.url)].slice(0,6))
  },[])
  // The navigation intent is consumed once. Do not apply a historic configuration on another visit.
  useEffect(() => {
    if (route.section === '/preflight') setRestore(undefined)
  }, [route.section])
  const colorBridge = useColorBridge(port)
  const [imageHost, setImageHost] = useState<HTMLDivElement | null>(null)
  const [colorAction, setColorAction] = useState<HTMLDivElement | null>(null)
  const [dashboardSearch, setDashboardSearch] = useState<{ query: string }>()
  const [searchIndex, setSearchIndex] = useState<SearchIndex>({ status: 'loading' })
  // #94 I11: responsive renders of the current live capture, shared by Preflight and Inspector for this session only.
  // A new capture, tab, grant or port gives a new key, which cancels a running capture and drops the renders.
  const live = page.capture && 'data' in page.capture ? page.capture : undefined
  const renderable = nativeApp && tabId !== undefined && !!live?.imageCapture && page.access.managed && covers(page.access, live.data.url)
    && supports(page.connection, 'responsive')
  const responsive = useResponsive(renderable ? port : undefined,
    renderable ? JSON.stringify([live.imageCapture, tabId, page.access]) : undefined)

  function searchFromDashboard(query: string) {
    setDashboardSearch({ query })
    navigate('/tools/search')
  }

  function onSelectPage(source: PageSelection) {
    setRestore(undefined)
    setChecking(undefined)
    selectPage(source)
    if (inspecting) {
      window.location.hash = route.section + (source.kind === 'tab' ? '?tab=' + source.tabId : '')
    } else if ((route.section === '/dashboard' && !nativeApp) || route.section === '/settings') navigate('/inspector')
  }

  return (
    <AppShell colorBridge={colorBridge} colorAction={colorAction} route={route} url={url} tabs={tabs}
      onSelectPage={onSelectPage} indexStatus={indexStatus}>
      {route.section === '/dashboard' && <Dashboard {...{tools,results,setRestore,selectedTab,selectPage:onSelectPage,url,hasQuery,page,analyze:inspect,check,preflightRead,searchIndex}} onSearch={searchFromDashboard} />}
      {(route.section === '/preflight' || preflightRead) &&
        <Preflight key={configurationKey} reportResult={reportResult} background={route.section !== '/preflight'}
          restored={restore && restore.url === pageAddress(url)?.href &&
            (restore.source === 'snapshot' ? restore.at === live?.capturedAt : hasQuery === false) ? restore : undefined} {...{url,hasQuery,tabId,page,port,responsive}} analyze={check} tab={selectedTab} />}
      {route.section === '/inspector' && <PageInspector key={route.revision} detail={route.detail} item={route.item} source={route.source} revision={route.revision} tabId={tabId} tab={selectedTab} onImageHost={setImageHost} url={url} hasQuery={hasQuery} page={page} analyze={inspect} responsive={responsive} />}
      {route.section === '/xray' && <XRayScreen tab={selectedTab} />}
      {route.section === '/workspace' && <Workspace />}
      {route.section === '/settings' && <Screen title="Nastavení" description="Přístup k webům a přenos dat AXO" label="Nastavení AXO">
        <div className="panel"><Settings connection={page.connection} access={page.access} /></div></Screen>}
      <ToolScreens tools={tools} sourceTab={tabId} imageHost={imageHost} route={route} page={page} url={url} port={port} analyze={inspect} colorAction={setColorAction}
        dashboardSearch={dashboardSearch} onIndexChange={setSearchIndex} />
    </AppShell>
  )
}

import { useState } from 'react'
import { nativeApp, type PageSelection } from '../core/bridge/bridge'
import { useColorBridge } from '../core/bridge/colorBridge'
import { useCurrentPage } from '../core/page/useCurrentPage'
import { Dashboard } from '../modules/dashboard/Dashboard'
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
  const route = useRoute()
  // Old bookmarks retain the tool’s live refresh after an explicit URL selection.
  const inspecting = (!route.legacy && route.section === '/inspector') || route.section === '/preflight'
  const nativeDashboard = nativeApp && route.section === '/dashboard'
  const { selectPage, analyze, configurationKey, selectedTab, tabId, hasQuery, tabs, port, url, indexStatus, page } = useCurrentPage(inspecting, route.inspectorTab, nativeDashboard)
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
    selectPage(source)
    if (inspecting) {
      window.location.hash = route.section + (source.kind === 'tab' ? '?tab=' + source.tabId : '')
    } else if ((route.section === '/dashboard' && !nativeApp) || route.section === '/settings') navigate('/inspector')
  }

  return (
    <AppShell colorBridge={colorBridge} colorAction={colorAction} route={route} url={url} tabs={tabs}
      onSelectPage={onSelectPage} indexStatus={indexStatus}>
      {route.section === '/dashboard' && <Screen title="Dashboard" label="Přehled AXO">
        <Dashboard selectedTab={selectedTab} connection={page.connection} searchIndex={searchIndex} onSearch={searchFromDashboard} /></Screen>}
      {route.section === '/preflight' && <Preflight key={configurationKey} {...{url,hasQuery,tabId,page,analyze,port,responsive}} tab={selectedTab} />}
      {route.section === '/inspector' && <PageInspector key={route.revision} detail={route.detail} item={route.item} source={route.source} revision={route.revision} tabId={tabId} tab={selectedTab} onImageHost={setImageHost} gallery={route.legacy === 'Images'} url={url} hasQuery={hasQuery} page={page} analyze={analyze} responsive={responsive}
        screenshots={nativeApp && supports(page.connection, 'screenshots') ? port : undefined} />}
      {route.section === '/xray' && <XRayScreen tab={selectedTab} />}
      {route.section === '/workspace' && <Workspace />}
      {route.section === '/settings' && <Screen title="Nastavení" description="Přístup k webům a přenos dat AXO" label="Nastavení AXO">
        <div className="panel"><Settings connection={page.connection} access={page.access} /></div></Screen>}
      <ToolScreens sourceTab={tabId} imageHost={imageHost} route={route} page={page} url={url} port={port} analyze={analyze} colorAction={setColorAction}
        dashboardSearch={dashboardSearch} onIndexChange={setSearchIndex} />
    </AppShell>
  )
}

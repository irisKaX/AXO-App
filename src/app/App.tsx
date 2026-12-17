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
      {route.section === '/preflight' && <Preflight key={configurationKey} {...{url,hasQuery,tabId,page,analyze,port}} />}
      {route.section === '/inspector' && <PageInspector key={route.revision} detail={route.detail} source={route.source} revision={route.revision} tabId={tabId} onImageHost={setImageHost} url={url} hasQuery={hasQuery} page={page} analyze={analyze} />}
      {route.section === '/xray' && <XRayScreen tab={selectedTab} />}
      {route.section === '/workspace' && <Workspace />}
      {route.section === '/settings' && <Screen title="Nastavení" description="Přístup k webům a přenos dat AXO" label="Nastavení AXO">
        <div className="panel"><Settings connection={page.connection} access={page.access} /></div></Screen>}
      <ToolScreens sourceTab={tabId} imageHost={imageHost} route={route} page={page} url={url} port={port} colorAction={setColorAction}
        dashboardSearch={dashboardSearch} onIndexChange={setSearchIndex} />
    </AppShell>
  )
}

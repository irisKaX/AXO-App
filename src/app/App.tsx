import { useState } from 'react'
import type { PageSelection } from '../core/bridge/bridge'
import { useColorBridge } from '../core/bridge/colorBridge'
import { useCurrentPage } from '../core/page/useCurrentPage'
import { Dashboard } from '../modules/dashboard/Dashboard'
import { Settings } from '../modules/settings/Settings'
import { Workspace } from '../modules/workspace/Workspace'
import { AppShell } from './AppShell'
import { ToolScreens } from './ToolScreens'
import { navigate, useRoute } from './routes'

export function App() {
  const route = useRoute()
  const { selectPage, tabs, port, url, indexStatus, page } = useCurrentPage()
  const colorBridge = useColorBridge(port)
  const [colorAction, setColorAction] = useState<HTMLDivElement | null>(null)

  function onSelectPage(source: PageSelection) {
    selectPage(source)
    if (route.section === '/dashboard' || route.section === '/settings') navigate('/tools/seo')
  }

  return (
    <AppShell colorBridge={colorBridge} colorAction={colorAction} section={route.section} url={url} tabs={tabs}
      onSelectPage={onSelectPage} indexStatus={indexStatus}>
      {route.section === '/dashboard' && <Dashboard />}
      {route.section === '/workspace' && <Workspace />}
      {route.section === '/settings' && <Settings />}
      <ToolScreens route={route} page={page} url={url} port={port} colorAction={setColorAction} />
    </AppShell>
  )
}

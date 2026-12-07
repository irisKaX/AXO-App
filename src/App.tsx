import { useState } from 'react'
import { AppShell } from './layout/AppShell'
import { ImageWorkspace } from './screens/ImageWorkspace'
import { Dashboard } from './screens/Dashboard'
import { PageDataView, seoScreens, type PageDataScreen } from './screens/PageDataView'
import type { PageSelection } from './lib/bridge'
import { useColorBridge } from './lib/colorBridge'
import { useBridge } from './lib/useBridge'
import { Settings } from './screens/Settings'

export type Screen = 'Dashboard' | 'Settings' | 'Obrázky' | PageDataScreen

export function App() {
  const [screen, setScreen] = useState<Screen>('Dashboard')

  const pageDataScreen = seoScreens.find((item) => item === screen)

  const [selection, setSelection] = useState<PageSelection | null>(null)
  const { status, tabs, capture, port, reading } = useBridge(selection)
  const colorBridge = useColorBridge(port)
  const selectedTab = selection?.kind === 'tab' ? tabs.find((tab) => tab.id === selection.tabId) : undefined
  const url = selection?.kind === 'url' ? selection.url : selectedTab?.url ?? ''

  const data = status.label === 'Connected' && capture && 'data' in capture ? capture.data : undefined
  const noindex = data?.robots.some(({ name, content }) =>
      /^(robots|googlebot)$/i.test(name.trim()) && /(?:^|[\s,])(?:noindex|none)(?=$|[\s,])/i.test(content))

  const indexable = data && !data.truncated && (!data.canonical || data.canonical === data.url)

  function selectPage(source: PageSelection) {
    setSelection(source)
    if (!pageDataScreen && screen !== 'Obrázky') setScreen('Metadata')
  }

  return (
    <AppShell colorBridge={colorBridge} screen={screen} onNavigate={setScreen} url={url} tabs={tabs} onSelectPage={selectPage}
      indexStatus={reading ? 'Ověřování…' : noindex ? 'Noindex' : indexable ? 'Indexovatelné' : 'Neznámý stav'}>
      {screen === 'Settings' && <Settings />}
      {screen === 'Dashboard' && <Dashboard />}
      {pageDataScreen && (
        <PageDataView screen={pageDataScreen} connection={status} selected={Boolean(selection)}
          reading={reading} capture={capture} />
      )}
      <ImageWorkspace url={url} port={port} hidden={screen !== 'Obrázky'} connection={status} selected={Boolean(selection)}
        reading={reading} capture={capture} />
    </AppShell>
  )
}

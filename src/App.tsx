import { useState } from 'react'
import { AppShell } from './layout/AppShell'
import { Dashboard } from './screens/Dashboard'
import { Metadata } from './screens/Metadata'
import type { PageSelection } from './lib/bridge'
import { useBridge } from './lib/useBridge'
import { Settings } from './screens/Settings'

export type Screen = 'Dashboard' | 'Metadata' | 'Settings'

export function App() {
  const [screen, setScreen] = useState<Screen>('Dashboard')

  const [selection, setSelection] = useState<PageSelection | null>(null)
  const { status, tabs, capture, reading } = useBridge(selection)
  const selectedTab = selection?.kind === 'tab' ? tabs.find((tab) => tab.id === selection.tabId) : undefined
  const url = selection?.kind === 'url' ? selection.url : selectedTab?.url ?? ''

  const noindex = status.label === 'Connected' && capture && 'data' in capture &&
    capture.data.robots.some(({ name, content }) =>
      /^(robots|googlebot)$/i.test(name.trim()) && /(?:^|[\s,])(?:noindex|none)(?=$|[\s,])/i.test(content))

  function selectPage(source: PageSelection) {
    setSelection(source)
    setScreen('Metadata')
  }

  return (
    <AppShell screen={screen} onNavigate={setScreen} url={url} tabs={tabs} onSelectPage={selectPage}
      indexStatus={reading ? 'Ověřování…' : noindex ? 'Noindex' : 'Neznámý stav'}>
      {screen === 'Settings' && <Settings />}
      {screen === 'Dashboard' && <Dashboard />}
      {screen === 'Metadata' && <Metadata connection={status} selected={Boolean(selection)} reading={reading} capture={capture} />}
    </AppShell>
  )
}

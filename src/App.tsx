import { useRef, useState } from 'react'
import { AppShell } from './layout/AppShell'
import { ImageWorkspace, type ImageTab, type ImageWorkspaceHandle } from './screens/ImageWorkspace'
import { Dashboard } from './screens/Dashboard'
import { PageDataView, type PageDataScreen } from './screens/PageDataView'
import type { PageSelection } from './lib/bridge'
import { useColorBridge } from './lib/colorBridge'
import { useBridge } from './lib/useBridge'
import { Settings } from './screens/Settings'
import { Qr } from './screens/Qr'
import { Search } from './screens/Search'

export type Screen = 'Dashboard' | 'Settings' | 'SEO/GEO' | 'Obrázky' | 'QR' | 'Hledání'

export function App() {
  const [screen, setScreen] = useState<Screen>('Dashboard')
  const [seoTab, setSeoTab] = useState<PageDataScreen | null>(null)
  const [imageTab, setImageTab] = useState<ImageTab | null>(null)
  const imageWorkspace = useRef<ImageWorkspaceHandle>(null)

  const [selection, setSelection] = useState<PageSelection | null>(null)
  const { status, tabs, capture, port, reading } = useBridge(selection)
  const colorBridge = useColorBridge(port)
  const selectedTab = selection?.kind === 'tab' ? tabs.find((tab) => tab.id === selection.tabId) : undefined
  const url = selection?.kind === 'url' ? selection.url : selectedTab?.url ?? ''

  const data = status.label === 'Connected' && capture && 'data' in capture ? capture.data : undefined
  const directives = new Set(data?.robots.flatMap(({ name, content }) =>
    /^(robots|googlebot)$/i.test(name.trim()) ? content.toLowerCase().split(/[\s,]+/) : []))
  const noindex = directives.has('noindex') || directives.has('none')
  const nofollow = directives.has('nofollow') || directives.has('none')
  const robotsKnown = data && (!data.truncated || (noindex && nofollow))

  function navigate(next: Screen) {
    setSeoTab(null)
    setImageTab(null)
    setScreen(next)
  }

  function selectPage(source: PageSelection) {
    setSelection(source)
    if (screen === 'Dashboard' || screen === 'Settings') navigate('SEO/GEO')
  }

  return (
    <AppShell colorBridge={colorBridge} screen={screen} onNavigate={navigate} url={url} tabs={tabs} onSelectPage={selectPage}
      indexStatus={robotsKnown ? `${noindex ? 'noindex' : 'index'}/${nofollow ? 'nofollow' : 'follow'}` : 'Neznámý stav'}>
      {screen === 'Settings' && <Settings />}
      {screen === 'Dashboard' && <Dashboard />}
      <PageDataView hidden={screen !== 'SEO/GEO'} active={seoTab} onSelect={setSeoTab} connection={status}
        selected={Boolean(selection)} reading={reading} capture={capture} />
      <ImageWorkspace ref={imageWorkspace} url={url} port={port} hidden={screen !== 'Obrázky'} active={imageTab}
        onSelect={setImageTab} connection={status} selected={Boolean(selection)}
        reading={reading} capture={capture} />
      <Qr url={url} hidden={screen !== 'QR'} onEdit={(image) => {
        imageWorkspace.current?.openEditor(image)
        setScreen('Obrázky')
      }} />
      <Search hidden={screen !== 'Hledání'} port={port} connection={status} />
    </AppShell>
  )
}

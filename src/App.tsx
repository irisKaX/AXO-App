import { useState } from 'react'
import { AppShell } from './layout/AppShell'
import { Dashboard } from './screens/Dashboard'
import { Metadata } from './screens/Metadata'
import { Settings } from './screens/Settings'

export type Screen = 'Dashboard' | 'Metadata' | 'Settings'

export function App() {
  const [screen, setScreen] = useState<Screen>('Dashboard')

  const [url, setUrl] = useState('')

  return (
    <AppShell screen={screen} onNavigate={setScreen} url={url} onUrlChange={setUrl}>
      {screen === 'Settings' && <Settings />}
      {screen === 'Dashboard' && <Dashboard />}
      {screen === 'Metadata' && <Metadata url={url} />}
    </AppShell>
  )
}

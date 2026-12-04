import { useState } from 'react'
import { AppShell } from './layout/AppShell'
import { Dashboard } from './screens/Dashboard'
import { Metadata } from './screens/Metadata'
import { Settings } from './screens/Settings'
import type { SearchConsoleToken } from './lib/searchConsole'

export type Screen = 'Dashboard' | 'Metadata' | 'Settings'

const screens = {
  Dashboard: <Dashboard />,
  Metadata: <Metadata />,
}

export function App() {
  const [screen, setScreen] = useState<Screen>('Dashboard')

  const [token, setToken] = useState<SearchConsoleToken>()

  return (
    <AppShell screen={screen} onNavigate={setScreen} token={token}>
      {screen === 'Settings' ? <Settings token={token} onToken={setToken} /> : screens[screen]}
    </AppShell>
  )
}

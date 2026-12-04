import { useState } from 'react'
import { AppShell } from './layout/AppShell'
import { Dashboard } from './screens/Dashboard'
import { Metadata } from './screens/Metadata'
import { Settings } from './screens/Settings'

export type Screen = 'Dashboard' | 'Metadata' | 'Settings'

const screens = {
  Dashboard: <Dashboard />,
  Metadata: <Metadata />,
}

export function App() {
  const [screen, setScreen] = useState<Screen>('Dashboard')

  return (
    <AppShell screen={screen} onNavigate={setScreen}>
      {screen === 'Settings' ? <Settings /> : screens[screen]}
    </AppShell>
  )
}

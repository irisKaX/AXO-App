import { useState } from 'react'
import { AppShell } from './layout/AppShell'
import { Dashboard } from './screens/Dashboard'
import { Metadata } from './screens/Metadata'

export type Screen = 'Dashboard' | 'Metadata' | 'Settings'

const screens = {
  Dashboard: <Dashboard />,
  Metadata: <Metadata />,
  Settings: <h1 className="screen-title">Settings</h1>,
}

export function App() {
  const [screen, setScreen] = useState<Screen>('Dashboard')

  return (
    <AppShell screen={screen} onNavigate={setScreen}>
      {screens[screen]}
    </AppShell>
  )
}

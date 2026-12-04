import { useState } from 'react'
import { AppShell } from './layout/AppShell'
import { Dashboard } from './screens/Dashboard'

export type Screen = 'Dashboard' | 'Tools' | 'Settings'

export function App() {
  const [screen, setScreen] = useState<Screen>('Dashboard')

  return (
    <AppShell screen={screen} onNavigate={setScreen}>
      {screen === 'Dashboard' ? <Dashboard /> : <h1 className="screen-title">{screen}</h1>}
    </AppShell>
  )
}

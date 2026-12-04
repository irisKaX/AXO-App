import { useState } from 'react'
import { AppShell } from './layout/AppShell'
import { Dashboard } from './screens/Dashboard'
import { SeoGeo } from './screens/SeoGeo'

export type Screen = 'Dashboard' | 'SEO/GEO' | 'Settings'

const screens = {
  Dashboard: <Dashboard />,
  'SEO/GEO': <SeoGeo />,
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

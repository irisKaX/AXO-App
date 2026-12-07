import type { ReactNode } from 'react'
import type { Screen } from '../App'
import type { BrowserTab, PageSelection } from '../lib/bridge'
import type { ColorBridge } from '../lib/colorBridge'
import { ColorPicker } from '../components/ColorPicker'
import { HeaderClock } from '../components/HeaderClock'
import { UrlNavigation, type IndexStatus } from '../components/UrlNavigation'

interface AppShellProps {
  colorBridge: ColorBridge
  screen: Screen
  onNavigate: (screen: Screen) => void
  url: string
  indexStatus: IndexStatus
  tabs: BrowserTab[]
  onSelectPage: (source: PageSelection) => void
  children: ReactNode
}

export function AppShell({ colorBridge, screen, onNavigate, url, indexStatus, tabs, onSelectPage, children }: AppShellProps) {
  return (
    <div className="app-shell">
      <header className="app-header flex items-center">
        <button type="button" className="brand" onClick={() => onNavigate('Dashboard')} aria-label="AXO Dashboard">
          AXO
        </button>
        <nav className="flex items-center gap-1" aria-label="Main navigation">
          <button type="button" className="nav-item nav-dashboard" aria-current={screen === 'Dashboard' ? 'page' : undefined}
            onClick={() => onNavigate('Dashboard')}>
            Dashboard
          </button>
          <button type="button" className="nav-item" aria-current={screen === 'SEO/GEO' ? 'page' : undefined}
            onClick={() => onNavigate('SEO/GEO')}>
            SEO/GEO
          </button>
          <button type="button" className="nav-item" aria-current={screen === 'Obrázky' ? 'page' : undefined}
            onClick={() => onNavigate('Obrázky')}>
            Obrázky
          </button>
          <button type="button" className="nav-item" aria-current={screen === 'QR' ? 'page' : undefined}
            onClick={() => onNavigate('QR')}>
            QR
          </button>
          <button type="button" className="nav-item" aria-current={screen === 'Hledání' ? 'page' : undefined}
            onClick={() => onNavigate('Hledání')}>
            Hledání
          </button>
        </nav>
        <UrlNavigation url={url} indexStatus={indexStatus} tabs={tabs} onSelectPage={onSelectPage} />
        <div className="header-actions">
          <ColorPicker bridge={colorBridge} />
          <button type="button" className="nav-item header-icon-button" aria-label="Settings"
            title="Settings" aria-current={screen === 'Settings' ? 'page' : undefined}
            onClick={() => onNavigate('Settings')}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M10 3h4l.6 2.6 1.5.9 2.6-.8 2 3.5-2 1.8v2l2 1.8-2 3.5-2.6-.8-1.5.9L14 21h-4l-.6-2.6-1.5-.9-2.6.8-2-3.5 2-1.8v-2l-2-1.8 2-3.5 2.6.8 1.5-.9L10 3Z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          </button>
          <HeaderClock />
        </div>
      </header>
      <main className="main-content">{children}</main>
    </div>
  )
}

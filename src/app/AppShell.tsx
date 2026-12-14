import type { ReactNode } from 'react'
import { linkTo, sections, type Route } from './routes'
import type { BrowserTab, PageSelection } from '../core/bridge/bridge'
import type { ColorBridge } from '../core/bridge/colorBridge'
import { ColorPicker } from '../tools/color-picker/ColorPicker'
import { HeaderClock } from '../components/HeaderClock'
import { UrlNavigation, type IndexStatus } from '../components/UrlNavigation'

interface AppShellProps {
  colorBridge: ColorBridge
  colorAction: HTMLDivElement | null
  section: Route['section']
  url: string
  indexStatus: IndexStatus
  tabs: BrowserTab[]
  onSelectPage: (source: PageSelection) => void
  children: ReactNode
}

export function AppShell({ colorBridge, colorAction, section, url, indexStatus, tabs, onSelectPage, children }: AppShellProps) {
  return (
    <div className="app-shell">
      <header className="app-header flex items-center">
        <a className="brand" href={linkTo('/dashboard')} aria-label="AXO Dashboard">AXO</a>
        <nav className="flex items-center gap-1 whitespace-nowrap" aria-label="Main navigation">
          {sections.map(({ path, label }) => (
            <a key={path} className={path === '/dashboard' ? 'nav-item nav-dashboard' : 'nav-item'}
              href={linkTo(path)} aria-current={section === path ? 'page' : undefined}>{label}</a>
          ))}
        </nav>
        <UrlNavigation url={url} indexStatus={indexStatus} tabs={tabs} onSelectPage={onSelectPage} />
        <div className="header-actions">
          <a className="nav-item" href={linkTo('/settings')} aria-current={section === '/settings' ? 'page' : undefined}>Settings</a>
          <ColorPicker bridge={colorBridge} actionHost={colorAction} />
          <HeaderClock />
        </div>
      </header>
      <main className="main-content">{children}</main>
    </div>
  )
}

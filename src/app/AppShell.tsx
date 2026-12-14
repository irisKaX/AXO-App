import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { Settings as SettingsIcon } from 'lucide-react'
import { linkTo, sections, type Route } from './routes'
import type { BrowserTab, PageSelection } from '../core/bridge/bridge'
import type { ColorBridge } from '../core/bridge/colorBridge'
import { ColorPicker } from '../tools/color-picker/ColorPicker'
import { BrandMark } from '../components/BrandMark'
import { HeaderClock } from '../components/HeaderClock'
import { QuickToolsDock } from '../components/shell/QuickToolsDock'
import { UrlNavigation, type IndexStatus } from '../components/UrlNavigation'

interface AppShellProps {
  colorBridge: ColorBridge
  colorAction: HTMLDivElement | null
  route: Route
  url: string
  indexStatus: IndexStatus
  tabs: BrowserTab[]
  onSelectPage: (source: PageSelection) => void
  /** Content for the left rail, reserved for the future Workspace/Notebook. Empty rails are hidden. */
  rail?: ReactNode
  children: ReactNode
}

export function AppShell({ colorBridge, colorAction, route, url, indexStatus, tabs, onSelectPage, rail, children }: AppShellProps) {
  const { section } = route
  const nav = useRef<HTMLElement>(null)

  // The active pill slides to the current section; it is hidden where no section is current.
  useLayoutEffect(() => {
    const element = nav.current
    if (!element) return
    function place() {
      const active = element!.querySelector<HTMLElement>('a[aria-current="page"]')
      const visible = active && active.offsetWidth > 0
      element!.style.setProperty('--indicator-opacity', visible ? '1' : '0')
      if (!visible) return
      element!.style.setProperty('--indicator-x', `${active.offsetLeft}px`)
      element!.style.setProperty('--indicator-width', `${active.offsetWidth}px`)
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(element)
    return () => observer.disconnect()
  }, [section])

  return (
    <div className="app-shell">
      <header className="app-header flex items-center">
        <a className="brand" href={linkTo('/dashboard')} aria-label="AXO Dashboard">
          <BrandMark />
          <span className="brand-word">AXO</span>
        </a>
        <nav ref={nav} className="main-nav flex items-center whitespace-nowrap" aria-label="Main navigation" data-indicator="">
          <span className="nav-indicator" aria-hidden="true" />
          {sections.map(({ path, label }) => (
            <a key={path} className={path === '/dashboard' ? 'nav-item nav-dashboard' : 'nav-item'}
              href={linkTo(path)} aria-current={section === path ? 'page' : undefined}>{label}</a>
          ))}
        </nav>
        <UrlNavigation url={url} indexStatus={indexStatus} tabs={tabs} onSelectPage={onSelectPage} />
        <div className="header-actions">
          <a className="nav-item header-icon-button" href={linkTo('/settings')} title="Settings"
            aria-current={section === '/settings' ? 'page' : undefined}>
            <SettingsIcon size={20} strokeWidth={1.5} aria-hidden="true" />
            <span className="sr-only">Settings</span>
          </a>
          <ColorPicker bridge={colorBridge} actionHost={colorAction} />
          <HeaderClock />
          {/* Profile area reserved; it stays empty until AXO has real profile functions. */}
        </div>
      </header>
      <aside className="app-rail" aria-label="Workspace">{rail}</aside>
      <main className="main-content">{children}</main>
      <QuickToolsDock route={route} />
    </div>
  )
}

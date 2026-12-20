import { useEffect, useRef, type ReactNode } from 'react'
import { Bell, Settings as SettingsIcon, type LucideIcon } from 'lucide-react'
import { linkTo, type Route } from './routes'
import type { BridgeStatus, BrowserTab, PageSelection } from '../core/bridge/bridge'
import type { SiteAccess } from '../core/bridge/siteAccess'
import type { ColorBridge } from '../core/bridge/colorBridge'
import { ColorPicker } from '../tools/color-picker/ColorPicker'
import type { SiteAction } from '../core/bridge/useSiteAction'
import { HeaderClock } from '../components/HeaderClock'
import logo from '../assets/axo-logo.png'
import { QuickToolsDock } from '../components/shell/QuickToolsDock'
import { PageControl, type IndexStatus } from '../components/header/PageControl'
import { HeaderNav } from '../components/header/HeaderNav'
import { HeaderTip } from '../components/header/HeaderTip'
import '../components/header/header.css'

interface AppShellProps {
  site: SiteAction
  colorBridge: ColorBridge
  colorAction: HTMLDivElement | null
  route: Route
  url: string
  indexStatus: IndexStatus
  tabs: BrowserTab[]
  subjectTab?: number
  selectedTab?: BrowserTab
  access: SiteAccess
  connection: BridgeStatus
  reading: boolean
  onSelectPage: (source: PageSelection) => void
  /** Content for the left rail, reserved for the future Workspace/Notebook. Empty rails are hidden. */
  rail?: ReactNode
  children: ReactNode
}

export function AppShell({ site, colorBridge, colorAction, route, url, indexStatus, tabs, subjectTab, selectedTab, access, connection, reading, onSelectPage, rail, children }: AppShellProps) {
  const { section } = route
  // #103: after a switch of screens the title of the new one takes focus, so the change is announced.
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    // Right after the commit, not in a later frame: a frame can arrive late in an inactive tab and would then take
    // focus away from a control the person has already reached. Focus already inside the new screen stays put.
    const screen = document.querySelector<HTMLElement>('.main-content > .screen:not([hidden])')
    if (screen && !screen.contains(document.activeElement)) screen.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true })
  }, [section, route.tool, route.imageTab])
  return (
    <div className="app-shell">
      <header className="app-header flex items-center">
        <a className="brand" href={linkTo('/dashboard')} aria-label="AXO Dashboard"><img src={logo} alt="" width="70" height="34" /></a>
        <HeaderNav current={section} />
        <PageControl {...{ url, tabs, subjectTab, selectedTab, indexStatus, site, access, connection, reading, onSelectPage }} />
        <div className="header-actions">
          <ColorPicker bridge={colorBridge} actionHost={colorAction} />
          <Unavailable icon={Bell} label="Upozornění" />
          <a className="nav-item header-icon-button" href={linkTo('/settings')} aria-label="Nastavení"
            aria-current={section === '/settings' ? 'page' : undefined}>
            <SettingsIcon strokeWidth={1.5} aria-hidden="true" />
            <span className="header-tip" aria-hidden="true">Nastavení</span>
          </a>
          <HeaderClock />
        </div>
        <HeaderTip />
      </header>
      <aside className="app-rail" aria-label="Workspace">{rail}</aside>
      <main className="main-content">{children}</main>
      <footer className="app-footer"><QuickToolsDock route={route} /></footer>
    </div>
  )
}

/**
 * A header action AXO does not offer yet (#103): a recognisable icon with its name and an explanation on hover and
 * focus. No counts, identity, dialog or theme change until the function exists.
 */
function Unavailable({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return <button type="button" className="nav-item header-icon-button header-optional" aria-disabled="true"
    aria-label={label + ' · Zatím není dostupné'} onClick={(event) => event.preventDefault()}>
    <Icon strokeWidth={1.5} aria-hidden="true" />
    <span className="header-tip" aria-hidden="true">{label} · Zatím není dostupné</span>
  </button>
}

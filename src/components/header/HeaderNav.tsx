import { Fragment, type KeyboardEvent } from 'react'
import { FolderKanban, LayoutDashboard, ListChecks, ScanEye, ScanSearch, type LucideIcon } from 'lucide-react'
import { linkTo, sections } from '../../app/routes'
import { Glide } from '../../design/Motion'

/** #132: the module icons, their names and one-line purpose, in the order Iris approved. */
const modules: Record<(typeof sections)[number]['path'], { icon: LucideIcon; title: string; note: string }> = {
  '/dashboard': { icon: LayoutDashboard, title: 'Dashboard', note: 'Přehled a rychlé akce' },
  '/inspector': { icon: ScanSearch, title: 'Page Inspector', note: 'Co je na vybrané stránce' },
  '/preflight': { icon: ListChecks, title: 'Preflight', note: 'Kontrola před publikací' },
  '/xray': { icon: ScanEye, title: 'X-Ray', note: 'Vrstvy přímo na stránce' },
  '/workspace': { icon: FolderKanban, title: 'Workspace', note: 'Rozpracované evidence' },
}
// Groups: Dashboard · this page (Inspector, Preflight, X-Ray) · Workspace.
const groupEnd = new Set(['/dashboard', '/xray'])

function arrows(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
  const items = [...event.currentTarget.querySelectorAll<HTMLAnchorElement>('a.nav-icon')]
  const index = items.indexOf(document.activeElement as HTMLAnchorElement)
  if (index < 0) return
  event.preventDefault()
  items[(index + (event.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length].focus()
}

export function HeaderNav({ current }: { current: string }) {
  return <nav className="main-nav" aria-label="Main navigation" onKeyDown={arrows}>
    {sections.map(({ path, label }) => {
      const { icon: Icon, title, note } = modules[path]
      const active = current === path
      return <Fragment key={path}>
        <a className="nav-icon" href={linkTo(path)} aria-current={active ? 'page' : undefined}
          data-tip={title} data-tip-note={note + (active ? ' · otevřeno' : '')}>
          <Icon size={20} strokeWidth={1.9} aria-hidden="true" /><span className="sr-only">{label}</span>
          {active && <Glide id="main-nav-glide" className="ax-glide" />}
        </a>
        {groupEnd.has(path) && <span className="nav-sep" aria-hidden="true" />}
      </Fragment>
    })}
  </nav>
}

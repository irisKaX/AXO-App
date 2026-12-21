import { linkTo, type Route } from '../../app/routes'
import { quickTools } from '../../app/quickTools'
import { Dock } from '../ui/dock'

/** The only place for Quick Tools (#68): a floating icon dock available on every screen. */
export function QuickToolsDock({ route }: { route: Route }) {
  const items = quickTools.map(({ id, label, path, tool, icon, image }) => ({
    id, label, icon, image, href: linkTo(path),
    // Image tools share one screen, so the exact tab decides which of them is current.
    current: tool === '/tools/images' ? route.imageTab !== null && linkTo(path) === window.location.hash : route.tool === tool,
  }))
  return <Dock label="Quick Tools" items={items} />
}

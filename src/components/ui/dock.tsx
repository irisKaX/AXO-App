import { useRef, type PointerEvent } from 'react'
import type { LucideIcon } from 'lucide-react'

export interface DockItem {
  id: string
  label: string
  href: string
  icon: LucideIcon
  /** AXO Glossy artwork (#128); the Lucide icon is the fallback. */
  image?: string
  current?: boolean
}

// Magnification follows the floating-dock principle (icons grow with pointer proximity, springy
// easing, tooltip); implementation and styling are AXO's own. Tune the feel with these two values.
const maxScale = 1.2
const range = 120

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Icon-only floating dock. Labels appear as tooltips on hover and keyboard focus. */
export function Dock({ label, items }: { label: string; items: readonly DockItem[] }) {
  const list = useRef<HTMLUListElement>(null)
  const frame = useRef(0)

  function magnify(event: PointerEvent<HTMLElement>) {
    if (event.pointerType === 'touch' || reducedMotion()) return
    const x = event.clientX
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      list.current?.querySelectorAll<HTMLElement>('.dock-item').forEach((item) => {
        const { left, width } = item.getBoundingClientRect()
        const distance = Math.min(Math.abs(x - (left + width / 2)) / range, 1)
        const scale = 1 + (maxScale - 1) * (Math.cos(distance * Math.PI) + 1) / 2
        item.style.setProperty('--dock-scale', scale.toFixed(3))
      })
    })
  }

  function reset() {
    cancelAnimationFrame(frame.current)
    list.current?.querySelectorAll<HTMLElement>('.dock-item').forEach((item) => item.style.removeProperty('--dock-scale'))
  }

  return (
    <nav className="dock" aria-label={label} onPointerMove={magnify} onPointerLeave={reset}>
      <ul ref={list} className="dock-list">
        {items.map(({ id, label: name, href, icon: Icon, image, current }) => (
          <li key={id} className="dock-slot">
            <a className="dock-item" href={href} aria-label={name} aria-current={current ? 'page' : undefined}>
              {image ? <img src={image} alt="" width="48" height="48" draggable={false} /> : <Icon aria-hidden="true" strokeWidth={1.75} />}
              <span className="dock-tooltip" aria-hidden="true">{name}</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}

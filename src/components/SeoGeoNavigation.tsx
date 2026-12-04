import { useEffect, useId, useRef, useState } from 'react'
import type { Screen } from '../App'

const destinations = ['Metadata'] as const satisfies readonly Screen[]

interface SeoGeoNavigationProps {
  screen: Screen
  onNavigate: (screen: Screen) => void
}

export function SeoGeoNavigation({ screen, onNavigate }: SeoGeoNavigationProps) {
  const [open, setOpen] = useState(false)
  const listId = useId()
  const disclosure = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return

    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !disclosure.current?.contains(event.target)) setOpen(false)
    }

    document.addEventListener('pointerdown', dismissOutside)
    return () => document.removeEventListener('pointerdown', dismissOutside)
  }, [open])

  return (
    <div ref={disclosure} className="relative"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return
        setOpen(false)
        trigger.current?.focus()
      }}>
      <button ref={trigger} type="button" className="nav-item seo-geo-trigger"
        aria-controls={listId} aria-expanded={open} data-active={destinations.some((item) => item === screen)}
        onClick={() => setOpen(!open)}>
        SEO/GEO
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor"
          strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m3 4.5 3 3 3-3" />
        </svg>
      </button>
      <ul id={listId} className="seo-geo-dropdown" hidden={!open}>
        {destinations.map((item) => (
          <li key={item}>
            <button type="button" className="nav-item w-full justify-items-start"
              aria-current={screen === item ? 'page' : undefined}
              onClick={() => {
                onNavigate(item)
                setOpen(false)
                trigger.current?.focus()
              }}>
              {item}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

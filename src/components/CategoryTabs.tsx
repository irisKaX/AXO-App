import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react'

export function CategoryTabs<T extends string>({ title, tabs, active, onSelect, hidden, renderPanel }: {
  title: string
  tabs: readonly T[]
  active: T | null
  onSelect: (tab: T) => void
  hidden: boolean
  renderPanel: (tab: T) => ReactNode
}) {
  const id = useId()
  const buttons = useRef<Array<HTMLButtonElement | null>>([])

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const positions = {
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }
    const next = positions[event.key as keyof typeof positions]
    if (typeof next !== 'number') return
    event.preventDefault()
    if (active !== null) onSelect(tabs[next])
    buttons.current[next]?.focus()
  }

  return (
    <section hidden={hidden} aria-labelledby={`${id}-title`} className="min-w-0 self-start space-y-4">
      <h1 id={`${id}-title`} className="screen-title">{title}</h1>
      <div role="tablist" aria-labelledby={`${id}-title`} className="flex gap-1 overflow-x-auto pb-2">
        {tabs.map((tab, index) => (
          <button key={tab} ref={(button) => { buttons.current[index] = button }}
            className="nav-item shrink-0 whitespace-nowrap aria-selected:bg-neutral-200 aria-selected:text-neutral-950"
            type="button" id={`${id}-tab-${index}`} role="tab" aria-selected={active === tab}
            aria-controls={`${id}-panel-${index}`} tabIndex={active === tab || (active === null && index === 0) ? 0 : -1}
            onClick={() => onSelect(tab)} onKeyDown={(event) => navigate(event, index)}>
            {tab}
          </button>
        ))}
      </div>
      {tabs.map((tab, index) => (
        <div key={tab} id={`${id}-panel-${index}`} role="tabpanel"
          aria-labelledby={`${id}-tab-${index}`} hidden={active !== tab} tabIndex={0}
          className="max-h-[70dvh] space-y-4 overflow-auto">
          {renderPanel(tab)}
        </div>
      ))}
    </section>
  )
}

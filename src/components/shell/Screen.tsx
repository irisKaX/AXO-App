import type { KeyboardEvent, ReactNode, Ref } from 'react'
import { quickTools } from '../../app/quickTools'

// Automatic activation for AXO's in-place tab lists. Leave controls with
// their own navigation (inputs, the URL picker, nested lists) alone.
function arrowTab(event: KeyboardEvent) {
  const button = event.target
  if (!(button instanceof HTMLButtonElement) || button.role !== 'tab' || event.defaultPrevented ||
      event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return
  const list = button.closest('[role=tablist]')
  if (!list) return
  const items = [...list.querySelectorAll<HTMLButtonElement>('[role=tab]:enabled')].filter(el => el.closest('[role=tablist]') === list && el.getClientRects().length)
  const index = items.indexOf(button)
  const vertical = list.getAttribute('aria-orientation') === 'vertical'
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length-1 :
    event.key === (vertical ? 'ArrowDown' : 'ArrowRight') ? (index+1)%items.length :
    event.key === (vertical ? 'ArrowUp' : 'ArrowLeft') ? (index+items.length-1)%items.length : undefined
  if (index < 0 || next === undefined) return
  event.preventDefault()
  items[next].focus()
  items[next].click()
}

/** Workspace templates of the AXO Layout System (#103): A single, B split 55/45, C sidebar 320 px, D nav 240 px, E grid. */
export type Template = 'single' | 'split' | 'sidebar' | 'nav' | 'grid'

/**
 * One screen of the full-tab AXO: the 72 px title band (name, short description, actions) and the workspace below it.
 * Every screen starts its workspace at the same edge; long content scrolls inside the workspace or its panels.
 */
export function Screen({ title, description, actions, hidden, label, headingRef, children, ...rest }: {
  title: string
  description?: ReactNode
  actions?: ReactNode
  hidden?: boolean
  /** Accessible name of the screen, when it differs from its title. */
  label?: string
  /** Receives focus after a switch of tools, so screen readers announce the new tool. */
  headingRef?: Ref<HTMLHeadingElement>
  children?: ReactNode
} & { [data: `data-${string}`]: string | number | undefined }) {
  const tool = quickTools.find(t => t.label === title)
  return <section className="screen" data-screen={title} onKeyDown={arrowTab} hidden={hidden} aria-label={label ?? title} {...rest}>
    <header className="screen-header">
      <div className="astra-title min-w-0">
        <h1 ref={headingRef} tabIndex={-1} className="outline-none">{title}
          {tool && <img alt="" width="32" height="32" src={tool.image} aria-hidden/>}
        </h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="screen-actions">{actions}</div>}
    </header>
    <div className="screen-body">{children}</div>
  </section>
}

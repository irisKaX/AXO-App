import type { ReactNode, Ref } from 'react'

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
  return <section className="screen" hidden={hidden} aria-label={label ?? title} {...rest}>
    <header className="screen-header">
      <div className="min-w-0">
        <h1 ref={headingRef} tabIndex={-1} className="outline-none">{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="screen-actions">{actions}</div>}
    </header>
    <div className="screen-body">{children}</div>
  </section>
}

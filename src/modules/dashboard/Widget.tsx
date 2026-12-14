import { useId, type ComponentPropsWithoutRef, type CSSProperties, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

interface WidgetProps extends ComponentPropsWithoutRef<'section'> {
  title: string
  action?: ReactNode
  /** Module icon shown in a tile of the module's tone. */
  icon?: LucideIcon
  /** Module colour; it tints the icon tile and the card's hover state. */
  tone?: string
  children?: ReactNode
}

export function Widget({ title, action, icon: Icon, tone, children, className = '', style, ...section }: WidgetProps) {
  const headingId = useId()

  return (
    <section {...section} className={`widget relative min-w-0 ${className}`} aria-labelledby={headingId}
      style={tone ? { ...style, '--tone': tone } as CSSProperties : style}>
      <div className="widget-head">
        {Icon && <span className="widget-icon" aria-hidden="true"><Icon strokeWidth={1.75} /></span>}
        <h2 id={headingId} title={title} className={action ? 'truncate' : undefined}>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

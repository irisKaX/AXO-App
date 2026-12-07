import { useId, type ComponentPropsWithoutRef, type ReactNode } from 'react'

interface WidgetProps extends ComponentPropsWithoutRef<'section'> {
  title: string
  action?: ReactNode
  children?: ReactNode
}

export function Widget({ title, action, children, className = '', ...section }: WidgetProps) {
  const headingId = useId()

  return (
    <section {...section} className={`widget relative min-w-0 ${className}`} aria-labelledby={headingId}>
      <div className="relative">
        <h2 id={headingId} title={title} className={`text-sm font-medium ${action ? 'truncate pe-8' : ''}`}>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

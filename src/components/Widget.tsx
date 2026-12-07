import { useId, type ReactNode } from 'react'

interface WidgetProps {
  title: string
  action?: ReactNode
  children?: ReactNode
}

export function Widget({ title, action, children }: WidgetProps) {
  const headingId = useId()

  return (
    <section className="widget" aria-labelledby={headingId}>
      <div className="relative">
        <h2 id={headingId} className="text-sm font-medium">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

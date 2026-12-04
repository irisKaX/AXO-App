import { useId, type ReactNode } from 'react'

interface WidgetProps {
  title: string
  wide?: boolean
  children?: ReactNode
}

export function Widget({ title, wide, children }: WidgetProps) {
  const headingId = useId()

  return (
    <section className={wide ? 'widget widget-wide' : 'widget'} aria-labelledby={headingId}>
      <h2 id={headingId} className="text-sm font-medium">{title}</h2>
      {children}
    </section>
  )
}

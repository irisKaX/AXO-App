import { useId, type ReactNode } from 'react'

interface WidgetProps {
  title: string
  children?: ReactNode
}

export function Widget({ title, children }: WidgetProps) {
  const headingId = useId()

  return (
    <section className="widget" aria-labelledby={headingId}>
      <h2 id={headingId} className="text-sm font-medium">{title}</h2>
      {children}
    </section>
  )
}

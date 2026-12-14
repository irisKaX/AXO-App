import { ArrowUpRight } from 'lucide-react'

/** Opens the widget's module; its hit area covers the whole card outside editing. */
export function WidgetToolButton({ href, label }: { href: string; label: string }) {
  return (
    <a href={href} title={label} aria-label={label}
      className="widget-tool-button ms-auto grid size-7 shrink-0 place-items-center rounded-full">
      <ArrowUpRight size={16} strokeWidth={1.75} aria-hidden="true" />
    </a>
  )
}

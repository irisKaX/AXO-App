import { Info } from 'lucide-react'
import type { ReactNode } from 'react'

/** AXO Aurora: an explanation that belongs to the data, shown as a quiet callout instead of grey small print. */
export function Note({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <p className={'ax-note ' + className}><Info size={16} aria-hidden="true" /><span>{children}</span></p>
}

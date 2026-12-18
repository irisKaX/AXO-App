import { createContext, useContext, useEffect, type ReactNode } from 'react'

/** #94 Basic UI: a section names its own counts next to its title ("81 celkem · 7 skrytých"). */
export const SummaryContext = createContext<(summary: ReactNode) => void>(() => {})

export function useSectionSummary(summary: string) {
  const set = useContext(SummaryContext)
  useEffect(() => { set(summary) }, [set, summary])
  useEffect(() => () => set(''), [set])
}

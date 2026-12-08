import { useEffect, useState } from 'react'
import type { PageSelection } from '../bridge/bridge'
import { useBridge } from '../bridge/useBridge'
import { collectRendered, recordFailure } from '../collector/collector'

export function useCurrentPage() {
  const [selection, selectPage] = useState<PageSelection | null>(null)
  const { status, tabs, capture, port, access, reading } = useBridge(selection)
  const selectedTab = selection?.kind === 'tab' ? tabs.find((tab) => tab.id === selection.tabId) : undefined
  const url = selection?.kind === 'url' ? selection.url : selectedTab?.url ?? ''

  const data = status.label === 'Connected' && capture && 'data' in capture ? capture.data : undefined
  // Every page read is recorded by the AXO Collector: its evidence, assets and occurrences, or the failed attempt.
  useEffect(() => {
    if (!capture) return
    const stored = 'data' in capture
      ? collectRendered(capture.data, capture.capturedAt)
      // A tab address carries no query, so both channels of the page are marked.
      : url ? recordFailure(url, 'rendered-dom', capture.error, Date.now(), selection?.kind === 'tab' ? ['page', 'variant'] : undefined) : undefined
    stored?.catch((error: unknown) => console.warn('AXO: collected page was not stored', error))
    // Recorded once per delivered result; the address belongs to that result.
  }, [capture])

  const directives = new Set(data?.robots.flatMap(({ name, content }) =>
    /^(robots|googlebot)$/i.test(name.trim()) ? content.toLowerCase().split(/[\s,]+/) : []))
  const noindex = directives.has('noindex') || directives.has('none')
  const nofollow = directives.has('nofollow') || directives.has('none')
  const robotsKnown = data && (!data.truncated || (noindex && nofollow))
  const indexStatus = robotsKnown
    ? `${noindex ? 'noindex' : 'index'}/${nofollow ? 'nofollow' : 'follow'}` as const
    : 'Neznámý stav' as const

  return { selectPage, tabs, port, url, indexStatus, access, page: { connection: status, access, selected: Boolean(selection), reading, capture } }
}

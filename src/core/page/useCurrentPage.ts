import { useEffect, useState } from 'react'
import type { PageSelection } from '../bridge/bridge'
import { useBridge } from '../bridge/useBridge'
import { recordPageAssets } from '../data/assets'

export function useCurrentPage() {
  const [selection, selectPage] = useState<PageSelection | null>(null)
  const { status, tabs, capture, port, access, reading } = useBridge(selection)
  const selectedTab = selection?.kind === 'tab' ? tabs.find((tab) => tab.id === selection.tabId) : undefined
  const url = selection?.kind === 'url' ? selection.url : selectedTab?.url ?? ''

  const data = status.label === 'Connected' && capture && 'data' in capture ? capture.data : undefined
  // Each capture is recorded in the shared database as domain assets and their occurrences.
  const capturedAt = data && capture && 'capturedAt' in capture ? capture.capturedAt : undefined
  useEffect(() => {
    if (data && capturedAt !== undefined) {
      recordPageAssets(data, capturedAt).catch((error: unknown) => console.warn('AXO: assets were not stored', error))
    }
  }, [data, capturedAt])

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

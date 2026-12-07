import { useState } from 'react'
import type { PageSelection } from '../bridge/bridge'
import { useBridge } from '../bridge/useBridge'

export function useCurrentPage() {
  const [selection, selectPage] = useState<PageSelection | null>(null)
  const { status, tabs, capture, port, reading } = useBridge(selection)
  const selectedTab = selection?.kind === 'tab' ? tabs.find((tab) => tab.id === selection.tabId) : undefined
  const url = selection?.kind === 'url' ? selection.url : selectedTab?.url ?? ''

  const data = status.label === 'Connected' && capture && 'data' in capture ? capture.data : undefined
  const directives = new Set(data?.robots.flatMap(({ name, content }) =>
    /^(robots|googlebot)$/i.test(name.trim()) ? content.toLowerCase().split(/[\s,]+/) : []))
  const noindex = directives.has('noindex') || directives.has('none')
  const nofollow = directives.has('nofollow') || directives.has('none')
  const robotsKnown = data && (!data.truncated || (noindex && nofollow))
  const indexStatus = robotsKnown
    ? `${noindex ? 'noindex' : 'index'}/${nofollow ? 'nofollow' : 'follow'}` as const
    : 'Neznámý stav' as const

  return { selectPage, tabs, port, url, indexStatus, page: { connection: status, selected: Boolean(selection), reading, capture } }
}

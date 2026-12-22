import { robotsState } from '../collector/profile'
import { covered } from '../collector/coverage'
import { hasUrlVariant } from '../../../extension/protocol.js'
import { useEffect, useState } from 'react'
import type { Channel } from '../data/database'
import { nativeApp, type PageSelection } from '../bridge/bridge'
import { covers } from '../bridge/siteAccess'
import { useBridge } from '../bridge/useBridge'
import { collectRendered, recordFailure } from '../collector/collector'
import { channelOf, renderedChannel } from '../collector/freshness'

export function useCurrentPage(inspecting: boolean, initialTab?: number, selectOnly = false) {
  const [selection, setSelection] = useState<PageSelection | null>(null)
  const [invalidated, invalidate] = useState<'document' | 'access'>()
  const [subject, setSubject] = useState<PageSelection | null>(() =>
    initialTab === undefined ? null : { kind: 'tab', tabId: initialTab })
  const [routeTab, setRouteTab] = useState(initialTab)
  if (routeTab !== initialTab) {
    setRouteTab(initialTab)
    if (initialTab !== undefined && initialTab !== routeTab) invalidate(undefined)
    if (initialTab !== undefined && (subject?.kind !== 'tab' || subject.tabId !== initialTab)) {
      setSubject({ kind: 'tab', tabId: initialTab })
      setSelection(null)
    }
  }
  function selectPage(source: PageSelection, readNow = false) {
    // Re-selecting a tab is not a new document. Real navigation, disconnect and
    // revocation are invalidated independently by the bridge, even for the same URL.
    invalidate(undefined)
    if (readNow) {
      setSubject(source)
      setSelection({ ...source })
      return
    }
    if (inspecting && source.kind === 'tab' && subject?.kind === 'tab' && subject.tabId === source.tabId &&
        selection && capture && 'data' in capture) return
    setSubject(source)
    const address = source.kind === 'url' ? source.url : tabs.find(tab => tab.id === source.tabId)?.url
    setSelection(inspecting || selectOnly || (nativeApp && (!address || !access.managed || !covers(access, address))) ? null : source)
  }
  function analyze() {
    invalidate(undefined)
    if (subject) setSelection({ ...subject })
  }
  const [addressRevision, setAddressRevision] = useState(0)
  // Legacy tool routes refresh an active read on navigation. Revocation always ends it.
  const clear = () => { setSelection(null); invalidate(undefined) }
  const end = (reason: 'document' | 'access') => {
    if (selection) invalidate(reason)
    setSelection(null)
  }
  const { status, tabs, capture, port, access, reading } = useBridge(selection, inspecting || selectOnly ? () => end('document') : undefined, id => {
    if (subject?.kind === 'tab' && (id === undefined || subject.tabId === id)) setAddressRevision(n => n + 1)
  }, nativeApp ? subject : undefined, () => end('access'))
  const configurationKey = JSON.stringify([subject, addressRevision])
  const selectedTab = subject?.kind === 'tab' ? tabs.find((tab) => tab.id === subject.tabId) : undefined
  const url = subject?.kind === 'url' ? subject.url : selectedTab?.url ?? ''

  const hasQuery = subject?.kind === 'url' ? hasUrlVariant(new URL(subject.url)) : selectedTab?.hasQuery
  const data = status.label === 'Connected' && capture && 'data' in capture ? capture.data : undefined
  // Every page read is recorded by the AXO Collector: its evidence, assets and occurrences, or the failed attempt.
  useEffect(() => {
    if (!capture) return
    // The failure belongs to the requested address: an opened URL is known exactly, a tab by its reported variant
    // (pagination only). An unknown variant (or an older bridge without the flag) cannot be attributed: nothing.
    const channel: Channel = subject?.kind === 'url' ? channelOf(subject.url) : selectedTab ? renderedChannel(selectedTab) : 'variant'
    const stored = 'data' in capture
      ? collectRendered(capture.data, capture.capturedAt)
      : url ? recordFailure(url, 'rendered-dom', capture.error, Date.now(), channel) : undefined
    stored?.catch((error: unknown) => console.warn('AXO: collected page was not stored', error))
    // Recorded once per delivered result; the address belongs to that result.
  }, [capture])

  const directives = data && robotsState(data.robots, undefined, covered(data.diagnostics,'robots'))
  const indexStatus = directives && directives.index !== 'unknown' && directives.follow !== 'unknown'
    ? `${directives.index}/${directives.follow}` as const : 'Neznámý stav' as const

  const pendingPage = !inspecting && !selection && url ? { url, analyze } : undefined
  return { selectPage, clear, analyze, configurationKey, selectedTab, tabId: selectedTab?.id,
    subjectTab: subject?.kind === 'tab' ? subject.tabId : undefined, hasQuery, tabs, port, url, indexStatus, access,
    page: { connection: status, invalidated, access, selected: Boolean(selection), pendingPage, reading, capture } }
}

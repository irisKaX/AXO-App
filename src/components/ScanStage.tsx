import type { ReactNode } from 'react'

/**
 * The state before evidence exists. `live` is true only while the Data Bridge is actually reading the
 * page, and then the scan moves; otherwise the same page waits still. Only the host name is real data,
 * the page outline is abstract, and no progress steps are claimed.
 */
export function ScanStage({ live, url, title, children, ...data }: {
  live: boolean
  url?: string
  title: string
  children?: ReactNode
  [data: `data-${string}`]: string | undefined
}) {
  let host = ''
  try { host = url ? new URL(url).host : '' } catch { /* not an address */ }
  return (
    <div className="scan-stage" data-live={live ? '' : undefined} {...data}>
      <div className="scan-page" aria-hidden="true">
        <i /><i /><i /><i /><i /><i /><i />
        <span className="scan-beam" />
      </div>
      <div className="scan-copy">
        {host && <span className="scan-host">{host}</span>}
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  )
}

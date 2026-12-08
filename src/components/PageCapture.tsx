import type { ReactNode } from 'react'
import type { BridgeStatus, Capture, PageMetadata } from '../core/bridge/bridge'
import type { SiteAccess } from '../core/bridge/siteAccess'
import { AccessNotice } from './AccessNotice'

export type PageCaptureProps = {
  connection: BridgeStatus
  access: SiteAccess
  selected: boolean
  reading: boolean
  capture?: Capture
}

export function PageCapture({ connection, access, selected, reading, capture, children }: PageCaptureProps & {
  children: (data: PageMetadata) => ReactNode
}) {
  const result = capture && 'data' in capture ? capture : undefined

  return (
    <>
      <div className="widget space-y-3">
        <p role="status">AXO Data Bridge · {connection.label}
          {'version' in connection && ` · v${connection.version}`}
        </p>
        {!selected && <p>Use Choose URL to select an open tab or enter an address.</p>}
        {reading && <p role="status">Reading page metadata…</p>}
        {capture && 'error' in capture && <p role="alert">{capture.error}</p>}
        {capture && 'error' in capture && capture.access && (
          <AccessNotice access={access} origins={[capture.access]}>Ke čtení stránky potřebuje AXO přístup k webu</AccessNotice>
        )}
      </div>
      {result && (
        <div className="widget min-w-0 space-y-3 break-words">
          <p>Captured {new Date(result.capturedAt).toLocaleString()}</p>
          {result.data.truncated && <p>Page data exceeded the collection limits. Some entries or values were shortened or omitted.</p>}
          {children(result.data)}
        </div>
      )}
    </>
  )
}

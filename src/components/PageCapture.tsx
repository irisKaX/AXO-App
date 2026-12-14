import type { ReactNode } from 'react'
import type { BridgeStatus, Capture, PageMetadata } from '../core/bridge/bridge'
import { missingOrigins, type SiteAccess } from '../core/bridge/siteAccess'
import { AccessNotice } from './AccessNotice'

export type PageCaptureProps = {
  connection: BridgeStatus
  access: SiteAccess
  pendingPage?: { url: string; analyze: () => void }
  selected: boolean
  reading: boolean
  capture?: Capture
}

export function PageCapture({ connection, access, selected, pendingPage, reading, capture, children }: PageCaptureProps & {
  children: (data: PageMetadata) => ReactNode
}) {
  const result = capture && 'data' in capture ? capture : undefined

  const missing = pendingPage ? missingOrigins(access, [pendingPage.url]) : []

  return (
    <>
      <div className="widget space-y-3">
        <p role="status" className="bridge-state" data-state={connection.label}>AXO Data Bridge · {connection.label}
          {'version' in connection && ` · v${connection.version}`}
        </p>
        {pendingPage && (missing.length
          ? <AccessNotice access={access} origins={missing}>Pro analýzu povolte přístup k webu</AccessNotice>
          : <button className="axo-action" disabled={connection.label !== 'Connected'} onClick={pendingPage.analyze}>Analyzovat</button>)}
        {!selected && !pendingPage && <p>Use Choose URL to select an open tab or enter an address.</p>}
        {reading && <p role="status" className="scan-inline">Reading page metadata…</p>}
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

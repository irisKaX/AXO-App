import type { BridgeStatus, Capture } from '../lib/bridge'
import { Metadata } from './Metadata'
import { Headings } from './Headings'
import { Links } from './Links'
import { Images } from './Images'

export const seoScreens = ['Metadata', 'Nadpisy', 'Odkazy'] as const
export type PageDataScreen = (typeof seoScreens)[number] | 'Obrázky'

const screens = {
  Metadata,
  Nadpisy: Headings,
  Odkazy: Links,
  Obrázky: Images,
}

export function PageDataView({ screen, connection, selected, reading, capture }: {
  screen: PageDataScreen
  connection: BridgeStatus
  selected: boolean
  reading: boolean
  capture?: Capture
}) {
  const result = capture && 'data' in capture ? capture : undefined
  const data = result?.data
  const Content = screens[screen]

  return (
    <section className="self-start space-y-4">
      <h1 className="screen-title">{screen}</h1>
      <div className="widget space-y-3">
        <p role="status">AXO Data Bridge · {connection.label}
          {'version' in connection && ` · v${connection.version}`}
        </p>
        {!selected && <p>Use Choose URL to select an open tab or enter an address.</p>}
        {reading && <p role="status">Reading page metadata…</p>}
        {capture && 'error' in capture && <p role="alert">{capture.error}</p>}
      </div>
      {data && result && (
        <div className="widget min-w-0 space-y-3 break-words">
          <p>Captured {new Date(result.capturedAt).toLocaleString()}</p>
          {data.truncated && <p>Page data exceeded the collection limits. Some entries or values were shortened or omitted.</p>}
          <Content data={data} />
        </div>
      )}
    </section>
  )
}

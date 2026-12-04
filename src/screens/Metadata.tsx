import type { BridgeStatus, Capture } from '../lib/bridge'

export function Metadata({ connection, selected, reading, capture }: {
  connection: BridgeStatus
  selected: boolean
  reading: boolean
  capture?: Capture
}) {
  const result = capture && 'data' in capture ? capture : undefined
  const data = result?.data
  const pageOrigin = data ? new URL(data.url).origin : ''
  const internal = data?.links.filter((link) => new URL(link).origin === pageOrigin) ?? []
  const external = data?.links.filter((link) => new URL(link).origin !== pageOrigin) ?? []

  return (
    <section className="self-start space-y-4">
      <h1 className="screen-title">Metadata</h1>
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
          <dl className="space-y-2">
            {Object.entries({
              URL: data.url, 'Page title': data.title, 'Meta title': data.metaTitle,
              'Meta description': data.description, Canonical: data.canonical,
            }).map(([label, value]) => (
              <div key={label}><dt className="font-semibold">{label}</dt><dd>{value || 'Missing'}</dd></div>
            ))}
          </dl>
          <MetadataList label="Robots" values={data.robots.map(({ name, content }) => `${name}: ${content}`)} />
          <MetadataList label="Headings" values={data.headings.map(({ level, text }) => `H${level}: ${text}`)} />
          <MetadataList label="Internal links" values={internal} />
          <MetadataList label="External links" values={external} />
          <MetadataList label="Images" values={data.images.map(({ url, alt }) =>
            `${url || 'Image URL unavailable'} · ALT: ${alt === null ? 'Missing' : alt || 'Empty'}`)} />
          <MetadataList label="Open Graph" values={data.openGraph.map(({ name, content }) => `${name}: ${content}`)} />
          <MetadataList label="JSON-LD" values={data.structured} />
          <MetadataList label="Microdata and RDFa" values={data.structuredMarkup.map(({ type, property, value }) =>
            [type, property, value].filter(Boolean).join(' · ')).filter(Boolean)} />
        </div>
      )}
    </section>
  )
}

function MetadataList({ label, values }: { label: string; values: string[] }) {
  return (
    <details>
      <summary className="cursor-pointer font-semibold">{label} ({values.length})</summary>
      <ul className="list-disc space-y-1 pl-6">
        {values.map((value, index) => <li key={index} className="[overflow-wrap:anywhere]">{value}</li>)}
      </ul>
    </details>
  )
}

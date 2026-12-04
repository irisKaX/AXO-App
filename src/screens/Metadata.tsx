import { useEffect, useState } from 'react'
import { comparableUrl, connectToBridge, readCapture, type BridgeStatus, type Capture } from '../lib/bridge'

export function Metadata({ url }: { url: string }) {
  const [connection, setConnection] = useState<BridgeStatus>({ label: 'Not connected' })
  const [capture, setCapture] = useState<Capture | null>(null)
  const [mode, setMode] = useState<'open' | 'manual'>('open')
  const [reading, setReading] = useState(false)
  const [checked, setChecked] = useState(false)

  useEffect(() => {
    let current = true
    function check() {
      void connectToBridge().then((status) => { if (current) setConnection(status) })
    }
    check()
    window.addEventListener('focus', check)
    return () => {
      current = false
      window.removeEventListener('focus', check)
    }
  }, [])

  async function loadCapture() {
    setReading(true)
    setCapture(null)
    try {
      const status = await connectToBridge()
      setConnection(status)
      if (status.label === 'Connected') setCapture(await readCapture())
      setChecked(true)
    } finally {
      setReading(false)
    }
  }

  const result = capture && 'data' in capture ? capture : undefined
  const mismatched = result && mode === 'manual' && (!url || result.data.url !== comparableUrl(url))
  const data = mismatched ? undefined : result?.data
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
        <label className="flex items-center gap-2">
          Source
          <select className="rounded border border-neutral-300 px-2 py-1" value={mode}
            onChange={(event) => {
              setMode(event.target.value === 'manual' ? 'manual' : 'open')
              setCapture(null)
              setChecked(false)
            }} disabled={reading}>
            <option value="open">Open page</option>
            <option value="manual">Manually entered URL</option>
          </select>
        </label>
        {mode === 'manual' && (url
          ? <a href={url} target="_blank" rel="noopener noreferrer" className="break-all underline">Open {url}</a>
          : <p>Use Choose URL to enter the address.</p>)}
        <p>On the page, right-click and select “Collect page metadata for AXO”. Then load the capture here.</p>
        <button type="button" className="nav-item url-submit" onClick={() => void loadCapture()} disabled={reading}>
          {reading ? 'Reading…' : 'Load latest capture'}
        </button>
        {capture && 'error' in capture && <p role="alert">{capture.error}</p>}
        {checked && connection.label === 'Connected' && !capture && <p>No capture is available.</p>}
        {mismatched && <p role="alert">The capture is from a different URL. If the page redirected, use Open page.</p>}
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

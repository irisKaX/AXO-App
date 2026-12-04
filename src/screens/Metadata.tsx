import { MetadataList } from '../components/MetadataList'
import type { PageMetadata } from '../lib/bridge'

export function Metadata({ data }: { data: PageMetadata }) {
  return (
    <>
      <dl className="space-y-2">
        {Object.entries({
          URL: data.url, 'Page title': data.title, 'Meta title': data.metaTitle,
          'Meta description': data.description, Canonical: data.canonical,
        }).map(([label, value]) => (
          <div key={label}><dt className="font-semibold">{label}</dt><dd>{value || 'Missing'}</dd></div>
        ))}
      </dl>
      <MetadataList label="Robots" values={data.robots.map(({ name, content }) => `${name}: ${content}`)} />
      <MetadataList label="Images" values={data.images.map(({ url, alt }) =>
        `${url || 'Image URL unavailable'} · ALT: ${alt === null ? 'Missing' : alt || 'Empty'}`)} />
      <MetadataList label="Open Graph" values={data.openGraph.map(({ name, content }) => `${name}: ${content}`)} />
      <MetadataList label="JSON-LD" values={data.structured} />
      <MetadataList label="Microdata and RDFa" values={data.structuredMarkup.map(({ type, property, value }) =>
        [type, property, value].filter(Boolean).join(' · ')).filter(Boolean)} />
    </>
  )
}

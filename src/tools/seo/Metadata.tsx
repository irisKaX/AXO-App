import type { PageMetadata } from '../../core/bridge/bridge'

export function Metadata({ data }: { data: Pick<PageMetadata, 'url' | 'title' | 'metaTitle' | 'description' | 'canonical'> }) {
  return (
    <dl className="space-y-2">
      {Object.entries({
        URL: data.url, 'Page title': data.title, 'Meta title': data.metaTitle,
        'Meta description': data.description, Canonical: data.canonical,
      }).map(([label, value]) => (
        <div key={label}><dt className="font-semibold">{label}</dt><dd>{value || 'Missing'}</dd></div>
      ))}
    </dl>
  )
}

import { MetadataList } from '../components/MetadataList'
import type { PageMetadata } from '../lib/bridge'

export function Images({ data }: { data: PageMetadata }) {
  return (
    <MetadataList label="Images" values={data.images.map(({ url, alt }) =>
      `${url || 'Image URL unavailable'} · ALT: ${alt === null ? 'Missing' : alt || 'Empty'}`)} />
  )
}

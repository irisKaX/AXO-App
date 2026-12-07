import { MetadataList } from '../components/MetadataList'
import type { PageMetadata } from '../lib/bridge'

export function JsonLd({ data }: { data: PageMetadata }) {
  return <MetadataList label="JSON-LD" values={data.structured} />
}

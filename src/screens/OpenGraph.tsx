import { MetadataList } from '../components/MetadataList'
import type { PageMetadata } from '../lib/bridge'

export function OpenGraph({ data }: { data: PageMetadata }) {
  return <MetadataList label="Open Graph" values={data.openGraph.map(({ name, content }) => `${name}: ${content}`)} />
}

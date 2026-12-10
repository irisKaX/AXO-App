import { MetadataList } from './MetadataList'
import type { PageMetadata } from '../../core/bridge/bridge'

export function OpenGraph({ data }: { data: Pick<PageMetadata, 'openGraph'> }) {
  return <MetadataList label="Open Graph" values={data.openGraph.map(({ name, content }) => `${name}: ${content}`)} />
}

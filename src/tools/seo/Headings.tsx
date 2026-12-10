import { MetadataList } from './MetadataList'
import type { PageMetadata } from '../../core/bridge/bridge'

export function Headings({ data }: { data: Pick<PageMetadata, 'headings'> }) {
  return <MetadataList label="Headings" values={data.headings.map(({ level, text }) => `H${level}: ${text}`)} />
}

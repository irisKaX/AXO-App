import { MetadataList } from './MetadataList'
import type { PageMetadata } from '../../core/bridge/bridge'

export function Headings({ data }: { data: PageMetadata }) {
  return <MetadataList label="Headings" values={data.headings.map(({ level, text }) => `H${level}: ${text}`)} />
}

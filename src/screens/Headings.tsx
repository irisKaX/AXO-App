import { MetadataList } from '../components/MetadataList'
import type { PageMetadata } from '../lib/bridge'

export function Headings({ data }: { data: PageMetadata }) {
  return <MetadataList label="Headings" values={data.headings.map(({ level, text }) => `H${level}: ${text}`)} />
}

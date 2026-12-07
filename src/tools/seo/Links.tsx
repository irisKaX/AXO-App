import { MetadataList } from './MetadataList'
import type { PageMetadata } from '../../core/bridge/bridge'

export function Links({ data }: { data: PageMetadata }) {
  const pageOrigin = new URL(data.url).origin
  const internal = data.links.filter((link) => new URL(link).origin === pageOrigin)
  const external = data.links.filter((link) => new URL(link).origin !== pageOrigin)

  return (
    <>
      <MetadataList label="Internal links" values={internal} />
      <MetadataList label="External links" values={external} />
    </>
  )
}

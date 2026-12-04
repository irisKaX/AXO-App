import { MetadataList } from '../components/MetadataList'
import type { WorkspaceImage } from '../lib/imageWorkspace'

export function Images({ images }: { images: WorkspaceImage[] }) {
  return (
    <MetadataList label="Images" values={images.map(({ sourceUrl, currentMetadata: { alt } }) =>
      `${sourceUrl || 'Image URL unavailable'} · ALT: ${alt === null ? 'Missing' : alt || 'Empty'}`)} />
  )
}

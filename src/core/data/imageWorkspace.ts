import type { PageMetadata } from '../bridge/bridge'
import { isPageContent } from '../collector/relevance'

export type ImageMetadata = {
  alt?: string | null
  width?: number
  height?: number
  renderedWidth?: number
  renderedHeight?: number
  loading?: 'lazy' | 'eager'
  bytes?: number
  format?: string
}

export type WorkspaceImage = {
  id: string
  source: 'local' | 'web' | 'screenshot'
  sourceUrl?: string
  original: { name?: string; file?: File; metadata: ImageMetadata }
  input?: { file: Blob; metadata: ImageMetadata }
  outputName?: string
  currentMetadata: ImageMetadata
  output?: Blob
  status: 'ready' | 'processing' | 'complete' | 'error'
}

type ImageOccurrence = ImageMetadata & { visible?: boolean; kind?: 'image' | 'background' }

export type WebWorkspaceImage = WorkspaceImage & {
  captureIndex: number
  occurrences: ImageOccurrence[]
}

export function webWorkspaceImages(data: PageMetadata): WebWorkspaceImage[] {
  const groups = new Map<string, WebWorkspaceImage>()
  data.images.forEach(({ url, visible, kind, global, ...metadata }, index) => {
    // Global images stay in the capture (and its indexes for Data Bridge) but are not listed (#32).
    if (!isPageContent({ global })) return
    const sourceUrl = url || undefined
    const address = sourceUrl ? new URL(sourceUrl) : undefined
    if (address) address.hash = ''
    const id = address?.href ?? JSON.stringify([data.url, index])
    const occurrence = { ...metadata, visible, kind }
    const group = groups.get(id)
    if (group) {
      if (visible && !group.occurrences.some((entry) => entry.visible)) {
        group.captureIndex = index
        group.sourceUrl = sourceUrl
        group.original.metadata = metadata
        group.currentMetadata = metadata
      }
      group.occurrences.push(occurrence)
      return
    }

    const segment = address?.protocol === 'data:' ? undefined : address?.pathname.split('/').pop() || undefined
    let name = segment
    if (segment) {
      try { name = decodeURIComponent(segment) } catch { /* Keep the original URL segment. */ }
    }
    groups.set(id, {
      id,
      source: 'web',
      sourceUrl,
      captureIndex: index,
      occurrences: [occurrence],
      original: { name, metadata },
      outputName: name,
      currentMetadata: metadata,
      status: 'ready',
    })
  })
  return Array.from(groups.values())
}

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

/** `number`: 1-based order of this file's use over the complete capture, global uses included. */
type ImageOccurrence = ImageMetadata & { index: number; visible?: boolean; kind?: 'image' | 'background'; number?: number; global?: boolean }

export type WebWorkspaceImage = WorkspaceImage & {
  captureIndex: number
  occurrences: ImageOccurrence[]
}

function imageAddress(source: string) {
  if (!source) return
  const address = new URL(source)
  address.hash = ''
  return address
}

/** Persist the count only. Renditions sharing an asset cannot be reconstructed from its stored address. */
export function contentImageUrlCount(data: PageMetadata) {
  const urls = new Set<string>()
  for (const image of data.images) {
    if (image.url && isPageContent(image)) urls.add(imageAddress(image.url)!.href)
  }
  return urls.size
}

/**
 * `everywhere`: also list global occurrences. Only a Preflight finding asks for it (#94 P3), so that its affected
 * element is reachable on the pinned capture; ordinary browsing keeps the page content (#32).
 */
export function webWorkspaceImages(data: PageMetadata, everywhere = false): WebWorkspaceImage[] {
  const groups = new Map<string, WebWorkspaceImage>()
  const uses = new Map<string, number>()
  data.images.forEach(({ url, visible, kind, global, ...metadata }, index) => {
    const sourceUrl = url || undefined
    const address = imageAddress(url)
    const id = address?.href ?? JSON.stringify([data.url, index])
    const number = (uses.get(id) ?? 0) + 1
    uses.set(id, number)
    // Global images stay in the capture (and its indexes for Data Bridge) and in the numbering, but are not listed (#32).
    if (!everywhere && !isPageContent({ global })) return
    const occurrence = { ...metadata, index, visible, kind, number, ...(global ? { global } : {}) }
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

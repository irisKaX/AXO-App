import type { PageMetadata } from './bridge'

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

export function webWorkspaceImages(data: PageMetadata): WorkspaceImage[] {
  return data.images.map(({ url, ...metadata }, index) => {
    const sourceUrl = url || undefined
    const segment = sourceUrl ? new URL(sourceUrl).pathname.split('/').pop() : undefined
    let name = segment
    if (segment) {
      try { name = decodeURIComponent(segment) } catch { /* Keep the original URL segment. */ }
    }
    return {
      id: JSON.stringify([data.url, index, url]),
      source: 'web',
      sourceUrl,
      original: { name, metadata },
      outputName: name,
      currentMetadata: metadata,
      status: 'ready',
    }
  })
}

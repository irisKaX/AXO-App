import type { PageMetadata } from './bridge'

type ImageMetadata = {
  alt?: string | null
  width?: number
  height?: number
  bytes?: number
  format?: string
}

export type WorkspaceImage = {
  id: string
  source: 'local' | 'web' | 'screenshot'
  sourceUrl?: string
  original: { name?: string; file?: File; metadata: ImageMetadata }
  outputName?: string
  currentMetadata: ImageMetadata
  output?: Blob
  status: 'ready' | 'processing' | 'complete' | 'error'
}

export function webWorkspaceImages(data: PageMetadata): WorkspaceImage[] {
  return data.images.map(({ url, alt }, index) => {
    const sourceUrl = url || undefined
    const name = sourceUrl ? new URL(sourceUrl).pathname.split('/').pop() || undefined : undefined
    const metadata = { alt }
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

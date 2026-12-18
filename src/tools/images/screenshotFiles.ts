import type { ScreenshotMode } from '../../core/bridge/screenshot'
import type { WorkspaceImage } from '../../core/data/imageWorkspace'
import { safeFilename, webpName } from '../../core/services/webp'
import type { Region } from './imageEdits'

export const modes = { full: 'Celá stránka', viewport: 'Viditelná oblast', element: 'HTML prvek', area: 'Vlastní výřez' }

export type Shot = {
  id: string
  name: string
  at: Date
  url?: string
  mode: ScreenshotMode
  scaled?: boolean
  original: Blob
  width: number
  height: number
  file: Blob
  crop?: Region
}

export function filename(shot: Shot) {
  const stem = safeFilename(shot.name.replace(/\.(webp|png)$/i, ''))
  return stem + (shot.file.type === 'image/webp' ? '.webp' : '.png')
}

export function transfer(shot: Shot, convert = false): WorkspaceImage {
  const name = filename(shot)
  const { width, height } = shot.crop ?? shot
  const metadata = { width, height, bytes: shot.file.size, format: shot.file.type }
  const file = new File([shot.file], name, { type: shot.file.type })
  return {
    id: crypto.randomUUID(), source: 'screenshot', sourceUrl: shot.url,
    original: { name, file, metadata }, currentMetadata: metadata, status: 'ready',
    outputName: convert ? webpName(name.replace(/\.[^.]+$/, '')) : name,
  }
}

// Never resample a rendered preview or a previous crop. Coordinates are original file pixels.
export async function encode(source: Blob, type: string, crop?: Region): Promise<Blob> {
  if (!crop && type === source.type) return source
  const bitmap = await createImageBitmap(source)
  const canvas = document.createElement('canvas')
  try {
    const { x, y, width, height } = crop ?? { x: 0, y: 0, width: bitmap.width, height: bitmap.height }
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Nedostatek paměti pro zpracování snímku.')
    context.drawImage(bitmap, x, y, width, height, 0, 0, width, height)
    const result = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, 0.94))
    if (result?.type !== type) throw new Error('Snímek v tomto formátu nebo rozměru nelze vytvořit.')
    return result
  } finally {
    bitmap.close()
    canvas.width = canvas.height = 0
  }
}

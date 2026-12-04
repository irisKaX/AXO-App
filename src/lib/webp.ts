import { zipSync } from 'fflate'
import type { WorkspaceImage } from './imageWorkspace'

export type ResizeOptions = {
  width: number
  height: number
  keepRatio: boolean
  noUpscale: boolean
}

export async function inspectImage(file: File) {
  const bitmap = await createImageBitmap(file)
  try {
    return { width: bitmap.width, height: bitmap.height }
  } finally {
    bitmap.close()
  }
}

export async function convertWebp(file: Blob, quality: number, resize?: ResizeOptions) {
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  try {
    let { width, height } = bitmap
    if (resize?.keepRatio) {
      const scale = Math.min(resize.width / width, resize.height / height, resize.noUpscale ? 1 : Infinity)
      width = Math.max(1, Math.round(width * scale))
      height = Math.max(1, Math.round(height * scale))
    } else if (resize) {
      width = resize.noUpscale ? Math.min(width, resize.width) : resize.width
      height = resize.noUpscale ? Math.min(height, resize.height) : resize.height
    }
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Prohlížeč nemohl připravit obrázek.')
    context.drawImage(bitmap, 0, 0, width, height)
    const output = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality / 100))
    if (output?.type !== 'image/webp') throw new Error('Prohlížeč nemohl vytvořit soubor WebP.')
    return { output, currentMetadata: { width, height, bytes: output.size, format: 'image/webp' } }
  } finally {
    bitmap.close()
    canvas.width = canvas.height = 0
  }
}

export function webpName(name = '') {
  const stem = name.trim().replace(/\.webp$/i, '').replace(/[<>:"/\\|?*\p{Cc}]/gu, '_').replace(/[. ]+$/, '')
  return (stem || 'obrazek') + '.webp'
}

export function downloadImage(file: Blob, name: string) {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  // Keep the URL valid while the browser starts saving the file.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function safeFilename(name: string) {
  return name.trim().replace(/[<>:"/\\|?*\p{Cc}]/gu, '_').replace(/[. ]+$/, '') || 'obrazek'
}

export async function downloadZip(files: { blob: Blob; name: string }[], archiveName: string) {
  const entries: Record<string, Uint8Array> = Object.create(null)
  const names = new Set<string>()
  for (const { blob, name: requestedName } of files) {
    const base = safeFilename(requestedName)
    const dot = base.lastIndexOf('.')
    const stem = dot > 0 ? base.slice(0, dot) : base
    const extension = dot > 0 ? base.slice(dot) : ''
    let name = base
    for (let suffix = 2; names.has(name.toLowerCase()); suffix++) {
      name = `${stem}-${suffix}${extension}`
    }
    names.add(name.toLowerCase())
    entries[name] = new Uint8Array(await blob.arrayBuffer())
  }
  // Image formats are already compressed, so store their bytes directly.
  const archive = zipSync(entries, { level: 0 })
  downloadImage(new Blob([archive], { type: 'application/zip' }), archiveName)
}

export function downloadWebpZip(images: WorkspaceImage[]) {
  return downloadZip(images.flatMap(({ output, outputName }) =>
    output ? [{ blob: output, name: webpName(outputName) }] : []), 'axo-webp.zip')
}

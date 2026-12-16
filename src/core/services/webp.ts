import { zipSync } from 'fflate'
import { withExif } from './webpExif'
import type { WorkspaceImage } from '../data/imageWorkspace'

export type ResizeOptions = {
  width: number
  height: number
  keepRatio: boolean
  noUpscale: boolean
}

async function isSvg(file: Blob) {
  if (/^image\/svg\+xml$/i.test(file.type)) return true
  if (file.type && file.type !== 'application/octet-stream' && file.type !== 'text/xml' && file.type !== 'application/xml') return false
  return /<svg[\s>]/i.test(await file.slice(0, 2048).text())
}

/** Decodes any image the browser can display. createImageBitmap cannot read SVG files, so they are
 * rasterized through an image element at the size the browser gives them. */
export async function decodeImage(file: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file)
  } catch (error) {
    if (!(await isSvg(file))) throw error
  }
  const url = URL.createObjectURL(new Blob([file], { type: 'image/svg+xml' }))
  const canvas = document.createElement('canvas')
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    let width = image.naturalWidth || 300
    let height = image.naturalHeight || 150
    const scale = Math.min(1, 16384 / width, 16384 / height, Math.sqrt(32_000_000 / (width * height)))
    width = Math.max(1, Math.round(width * scale))
    height = Math.max(1, Math.round(height * scale))
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Prohlížeč nemohl připravit obrázek.')
    context.drawImage(image, 0, 0, width, height)
    return await createImageBitmap(canvas)
  } finally {
    URL.revokeObjectURL(url)
    canvas.width = canvas.height = 0
  }
}

export const maxWebpInput = 40_000_000

async function converterInput(file: Blob) {
  if (file.size > maxWebpInput) throw new Error('Soubor překračuje limit 40 MB.')
  if (!file.size) throw new Error('Soubor je prázdný.')
  try {
    return await decodeImage(file)
  } catch {
    throw new Error('Obrázek je poškozený nebo má nepodporovaný formát.')
  }
}

export async function inspectImage(file: Blob) {
  const bitmap = await converterInput(file)
  try {
    return { width: bitmap.width, height: bitmap.height }
  } finally {
    bitmap.close()
  }
}

// Chrome can prepend extended headers and a color profile. Walk padded RIFF chunks,
// without reading pixel data or looking for signatures inside a profile.
async function isLossless(output: Blob) {
  for (let offset = 12; offset + 8 <= output.size;) {
    const header = new DataView(await output.slice(offset, offset + 8).arrayBuffer())
    const type = header.getUint32(0)
    if (type === 0x5650384c) return true // VP8L
    if (type === 0x56503820) return false // VP8
    const length = header.getUint32(4, true)
    offset += 8 + length + length % 2
  }
  return false
}

export async function convertWebp(file: Blob, quality: number | 'lossless', resize?: ResizeOptions, background?: string, preserveExif = false) {
  const bitmap = await converterInput(file)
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
    if (width > 16383 || height > 16383) {
      throw new Error('Zmenšete výstup na nejvýše 16 383 px na stranu.')
    }
    if (width * height > Math.max(64_000_000, bitmap.width * bitmap.height)) {
      throw new Error('Při zvětšování omezte výstup na 64 Mpx.')
    }
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Prohlížeč nemohl připravit obrázek.')
    if (background) {
      context.fillStyle = background
      context.fillRect(0, 0, width, height)
    }
    context.drawImage(bitmap, 0, 0, width, height)
    const output = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality === 'lossless' ? 1 : quality / 100))
    if (output?.type !== 'image/webp') throw new Error('Prohlížeč nemohl vytvořit soubor WebP.')
    // Canvas quality 1 isn't guaranteed to mean lossless. Verify the actual WebP bitstream.
    if (quality === 'lossless' && !await isLossless(output)) {
      throw new Error('Tento prohlížeč nevytvořil bezztrátový WebP.')
    }
    const result = preserveExif ? await withExif(file, output, width, height) : output
    return {
      output: result, currentMetadata: { width, height, bytes: result.size, format: 'image/webp' },
      exif: preserveExif ? result !== output : undefined,
      inputSize: { width: bitmap.width, height: bitmap.height },
    }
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

export async function downloadZip(files: { blob: Blob; name: string }[], archiveName: string, signal?: AbortSignal) {
  const entries: Record<string, Uint8Array> = Object.create(null)
  const names = new Set<string>()
  for (const { blob, name: requestedName } of files) {
    signal?.throwIfAborted()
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
  signal?.throwIfAborted()
  const archive = zipSync(entries, { level: 0 })
  downloadImage(new Blob([archive], { type: 'application/zip' }), archiveName)
}

export function downloadWebpZip(images: WorkspaceImage[]) {
  return downloadZip(images.flatMap(({ output, outputName }) =>
    output ? [{ blob: output, name: webpName(outputName) }] : []), 'axo-webp.zip')
}

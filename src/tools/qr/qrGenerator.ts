/// <reference types="vite/client" />
import { encode, QrCodeDataType, type QrCodeGenerateResult } from 'uqr'
import whiteSvg from './o2-white.svg?raw'
import o2Svg from './o2-logo.svg?raw'

import { gradient, inkIndex, o2Blue, presets, type Artwork, type QrStyle } from './qrDesign'
import { finder, modulePath } from './qrPaths'

export const qrTypes = ['URL', 'Text', 'Telefon', 'SMS', 'E-mail'] as const
export type QrType = typeof qrTypes[number]
export { o2Blue, qrStyles, type QrStyle } from './qrDesign'

export const minimumMargin = 4
export const maximumLogo = 20

function parseUrl(value: string) {
  try { return new URL(value) } catch { return undefined }
}

export function qrPayload(type: QrType, input: string, subject: string, message: string): string {
  if (type === 'Text') return input
  const value = input.trim()
  if (!value) return ''
  switch (type) {
    case 'URL': {
      const explicitScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(value)
      const address = parseUrl(explicitScheme ? value : `https://${value}`)
      if (!address || !/^https?:$/.test(address.protocol) || address.username || address.password ||
          /\s/.test(value) || (!explicitScheme && !address.hostname.includes('.') && address.hostname !== 'localhost' &&
          !address.hostname.startsWith('['))) throw new Error('Zadejte platnou webovou adresu.')
      return address.href
    }
    case 'Telefon':
    case 'SMS': {
      const number = value.replace(/[\s().-]/g, '')
      if (!/^\+?\d+$/.test(number)) throw new Error('Zadejte platné telefonní číslo.')
      return type === 'Telefon' ? `tel:${number}` :
        `sms:${number}${message ? `?body=${encodeURIComponent(message)}` : ''}`
    }
    case 'E-mail': {
      if (!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(value)) throw new Error('Zadejte platnou e-mailovou adresu.')
      const [local, domain] = value.split('@')
      const host = parseUrl(`https://${domain}`)
      if (!host || host.host !== host.hostname || host.pathname !== '/' || host.search || host.hash ||
          /[/\\:#?%]/.test(domain)) throw new Error('Zadejte platnou e-mailovou adresu.')
      const query = [
        subject && `subject=${encodeURIComponent(subject)}`,
        message && `body=${encodeURIComponent(message)}`,
      ].filter(Boolean).join('&')
      return `mailto:${encodeURIComponent(local)}@${host.hostname}${query ? `?${query}` : ''}`
    }
  }
}

export function encodeQr(payload: string, hasLogo: boolean) {
  return encode(payload, { ecc: hasLogo ? 'H' : 'M', border: 0 })
}

export function isHex(value: string) {
  return /^#[0-9a-f]{6}$/i.test(value)
}

export function qrContrast(foreground: string, background: string) {
  const luminance = (hex: string) => {
    const channels = hex.slice(1).match(/../g)!.map((channel) => Number.parseInt(channel, 16) / 255)
    const [r, g, b] = channels.map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  // Prefer dark modules on a light background.
  return (luminance(background) + 0.05) / (luminance(foreground) + 0.05)
}

type QrDesign = {
  style: QrStyle
  art?: Artwork
  foreground: string
  background: string
  transparent?: boolean
  margin: number
  whiteLogo?: boolean
  logoSize: number
  width: number
  height: number
}

// Larger QR versions can have alignment marks at the center. Move the entire
// logo to the nearest free row instead of punching a hole in the supplied paths.
function logoArea({ size, types }: QrCodeGenerateResult, percent: number) {
  const center = Math.floor(size / 2)
  // Reserve whole cells including at least a half-module of clear space on each side.
  const width = Math.min(size, 75) * Math.min(percent, maximumLogo) / 100
  const half = Math.ceil(width / 2)
  for (let r = half; r >= 1; r--) {
    const x = center - r, side = 2 * r + 1
    for (let dy = 0; dy <= center - r; dy++) {
      for (const y of [x + dy, x - dy]) {
        if (types.slice(y, y + side).every(row => row.slice(x, x + side).every(t => t === QrCodeDataType.Data))) {
          return { x, y, side, width: Math.min(width, side - 1) }
        }
      }
    }
  }
  throw new Error('Logo se do kódu nevejde.')
}

export function renderQr(matrix: QrCodeGenerateResult, design: QrDesign) {
  const { size, data, types } = matrix
  const { width, height, style, foreground, background, transparent, whiteLogo } = design
  const span = size + 2 * Math.max(design.margin, minimumMargin)
  const viewWidth = span * width / Math.min(width, height)
  const viewHeight = span * height / Math.min(width, height)
  const { body, frame, center, paint, logo: branded, frameColor, centerColor } = design.art ?? {
    ...presets[style], paint: { layout: 'Jedna barva', colors: [foreground], angle: 45 },
  }
  const logo = branded ? logoArea(matrix, design.logoSize) : undefined
  const stops = paint.layout === 'Jedna barva' ? paint.colors.slice(0, 1) : paint.colors
  if (![...stops, frameColor ?? stops[0], centerColor ?? stops[0], transparent ? '#FFFFFF' : background].every(isHex)) throw new Error('Neplatná barva.')
  const defs = gradient(paint, size)
  const paths = stops.map(() => '')
  data.forEach((row, y) => row.forEach((dark, x) => {
    if (!dark || types[y][x] === QrCodeDataType.Position) return
    if (logo && x >= logo.x && x < logo.x + logo.side && y >= logo.y && y < logo.y + logo.side) return
    // Do not decorate timing, alignment, version or format modules.
    const shape = types[y][x] === QrCodeDataType.Data ? body : 'Čtverce'
    paths[inkIndex(paint, x, y, size)] += modulePath(x, y, shape, data)
  }))
  const modules = paths.map((path, i) => path ?
    `<path fill="${defs ? 'url(#ink)' : stops[i]}" d="${path}"/>` : '').join('')
  const corners = [[0, 0, 0], [size - 7, 0, 90], [0, size - 7, -90]].map(([x, y, rotation], i) => {
    const ink = defs ? stops[i % stops.length] : stops[0]
    const eye = finder(frame, center, frameColor ?? ink, centerColor ?? frameColor ?? ink)
    return `<g transform="translate(${x} ${y}) rotate(${rotation} 3.5 3.5)">${eye}</g>`
  }).join('')
  let brand = ''
  if (logo) {
    const { x, y, side } = logo
    const svg = whiteLogo ? whiteSvg : o2Svg
    const inset = (side - logo.width) / 2
    const scale = logo.width / 200
    // Keep an opaque, unadorned backing even when the rest of the QR is transparent.
    brand = `<rect x="${x}" y="${y}" width="${side}" height="${side}" fill="${whiteLogo ? o2Blue : '#FFFFFF'}"/>` +
      `<g transform="translate(${x + inset} ${y + inset + 1.5 * scale}) scale(${scale})">${svg}</g>`
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${viewWidth} ${viewHeight}">` +
    (defs ? `<defs>${defs}</defs>` : '') +
    (transparent ? '' : `<rect width="100%" height="100%" fill="${background}"/>`) +
    `<g transform="translate(${(viewWidth - size) / 2} ${(viewHeight - size) / 2})">${modules}${corners}${brand}</g></svg>`
}

export function qrPreview(svg: string) {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
}

async function drawImage(url: string) {
  const image = new Image()
  image.src = url
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Prohlížeč nemohl připravit obrázek.')
  context.drawImage(image, 0, 0)
  return canvas
}

export async function exportQr(svg: string, format: 'png' | 'svg' | 'webp') {
  if (format === 'svg') return new Blob([svg], { type: 'image/svg+xml' })
  const canvas = await drawImage(qrPreview(svg))
  const type = `image/${format}`
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 1))
  if (blob?.type !== type) throw new Error(`Prohlížeč nepodporuje export ${format.toUpperCase()}.`)
  return blob
}

// Test the selected export bytes locally. Transparent ink is checked on white.
// Reducing the raster keeps memory bounded and simulates more than one scan scale.
export async function readExport(svg: string, format: 'png' | 'svg' | 'webp', payload: string) {
  const [{ default: decode }, blob] = await Promise.all([import('jsqr'), exportQr(svg, format)])
  const url = URL.createObjectURL(blob)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error('Nelze načíst obrázek.')
    const side = Math.min(img.naturalWidth, img.naturalHeight)
    const expected = new TextEncoder().encode(payload)
    for (const size of new Set([Math.min(side, 512), Math.min(side, 900), Math.min(side, 360)])) {
      canvas.width = canvas.height = size
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, size, size)
      ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size)
      const qr = decode(ctx.getImageData(0, 0, size, size).data, size, size, { inversionAttempts: 'dontInvert' })
      if (qr && qr.binaryData.length === expected.length && qr.binaryData.every((byte, i) => byte === expected[i])) return true
    }
    return false
  } finally { URL.revokeObjectURL(url) }
}

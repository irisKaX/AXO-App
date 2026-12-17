/// <reference types="vite/client" />
import { encode, QrCodeDataType, type QrCodeGenerateResult } from 'uqr'
import whiteSvg from './o2-white.svg?raw'
import o2Svg from './o2-logo.svg?raw'

export const qrTypes = ['URL', 'Text', 'Telefon', 'SMS', 'E-mail'] as const
export type QrType = typeof qrTypes[number]
export const qrStyles = ['Klasický černý', 'Jemně zaoblený', 'Kruhové body', 'Tekutý propojený',
  'Geometrický', 'Minimální pixel', 'Organický', 'O₂ Signature'] as const
export type QrStyle = typeof qrStyles[number]

export const minimumMargin = 4
export const maximumLogo = 20
export const o2Blue = '#0050FF'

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
  foreground: string
  background: string
  transparent?: boolean
  margin: number
  whiteLogo?: boolean
  logoSize: number
  width: number
  height: number
}

// Work in modules. Only data cells take the decorative shapes. Keep the timing,
// alignment and format bits solid, and the 7:5:3 finder geometry independent.
function modulePath(x: number, y: number, style: QrStyle, row: boolean[], below?: boolean[]) {
  const start = `M${x} ${y}`
  switch (style) {
    case 'Jemně zaoblený':
    case 'O₂ Signature':
      return start + 'm.3.02h.4q.28 0 .28.28v.4q0 .28-.28.28h-.4q-.28 0-.28-.28v-.4q0-.28.28-.28z'
    case 'Kruhové body':
      return start + 'm.04.5a.46.46 0 1 0 .92 0a.46.46 0 1 0-.92 0z'
    case 'Tekutý propojený':
      return start + 'm.04.5a.46.46 0 1 1 .92 0a.46.46 0 1 1-.92 0z' +
        (row[x+1] ? start + 'm.5.1h1v.8h-1z' : '') + (below?.[x] ? start + 'm.1.5h.8v1h-.8z' : '')
    case 'Geometrický':
      return start + 'm.5 0l.5.5-.5.5-.5-.5z'
    case 'Minimální pixel':
      return start + 'm.07.07h.86v.86h-.86z'
    case 'Organický':
      return start + ((x + y) % 2
        ? 'm.05.05h.45q.45 0 .45.45v.45h-.45q-.45 0-.45-.45z'
        : 'm.95.05v.45q0 .45-.45.45h-.45v-.45q0-.45.45-.45z')
    default:
      return start + 'h1v1h-1z'
  }
}

function finder(style: QrStyle) {
  switch (style) {
    case 'Kruhové body':
      return '<circle cx="3.5" cy="3.5" r="3" stroke="currentColor" fill="none"/><circle cx="3.5" cy="3.5" r="1.5"/>'
    case 'Geometrický':
      return '<path fill-rule="evenodd" d="M1 0H6L7 1V6L6 7H1L0 6V1ZM1.5 1H5.5L6 1.5V5.5L5.5 6H1.5L1 5.5V1.5Z"/><path d="M2.7 2H4.3L5 2.7V4.3L4.3 5H2.7L2 4.3V2.7Z"/>'
    case 'Organický':
      return '<path d="M.5 3Q.5.5 3 .5H5.5Q6.5.5 6.5 1.5V4Q6.5 6.5 4 6.5H1.5Q.5 6.5 .5 5.5Z" fill="none" stroke="currentColor"/><path d="M5 2V3.5Q5 5 3.5 5H2V3.5Q2 2 3.5 2Z"/>'
    case 'Minimální pixel':
      return '<rect x=".45" y=".45" width="6.1" height="6.1" fill="none" stroke="currentColor" stroke-width=".9"/><rect x="2.1" y="2.1" width="2.8" height="2.8"/>'
    default: {
      const radius = style === 'Klasický černý' ? 0 : style === 'Tekutý propojený' ? 2.3 : 1.6
      return `<rect x=".5" y=".5" width="6" height="6" rx="${radius}" fill="none" stroke="currentColor"/><rect x="2" y="2" width="3" height="3" rx="${radius / 2}"/>`
    }
  }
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
  const logo = style === 'O₂ Signature' ? logoArea(matrix, design.logoSize) : undefined
  let modules = ''
  data.forEach((row, y) => row.forEach((dark, x) => {
    if (!dark || types[y][x] === QrCodeDataType.Position) return
    if (logo && x >= logo.x && x < logo.x + logo.side && y >= logo.y && y < logo.y + logo.side) return
    modules += modulePath(x, y, types[y][x] === QrCodeDataType.Data ? style : 'Klasický černý', row, data[y+1])
  }))
  const eye = finder(style)
  const corners = [[0, 0], [size - 7, 0], [0, size - 7]].map(([x,y]) =>
    `<g transform="translate(${x} ${y})">${eye}</g>`).join('')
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
    (transparent ? '' : `<rect width="100%" height="100%" fill="${background}"/>`) +
    `<g transform="translate(${(viewWidth - size) / 2} ${(viewHeight - size) / 2})" color="${foreground}" fill="${foreground}"><path d="${modules}"/>${corners}${brand}</g></svg>`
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

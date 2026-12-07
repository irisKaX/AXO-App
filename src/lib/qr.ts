/// <reference types="vite/client" />
import { encode, QrCodeDataType, type QrCodeGenerateResult } from 'uqr'
import o2Svg from '../assets/o2-logo.svg?raw'

export const qrTypes = ['URL', 'Text', 'Telefon', 'SMS', 'E-mail'] as const
export type QrType = typeof qrTypes[number]
export const qrStyles = ['Klasický', 'Zaoblený', 'Tečkovaný', 'Elegantní', 'O2 Brand'] as const
export type QrStyle = typeof qrStyles[number]

export const minimumMargin = 4
export const maximumLogo = 20
export const o2Blue = '#0050FF'
export const o2Logo = 'data:image/svg+xml;base64,' + btoa(o2Svg)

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
  logo?: string
  logoSize: number
  width: number
  height: number
}

function darkModule(x: number, y: number, style: QrStyle) {
  if (style === 'Tečkovaný') return `M${x + 0.06} ${y + 0.5}a.44.44 0 1 0 .88 0a.44.44 0 1 0 -.88 0z`
  if (style === 'Elegantní') return `M${x + 0.5} ${y}l.5.26v.48l-.5.26-.5-.26v-.48z`
  if (style === 'Zaoblený') return `M${x + 0.24} ${y}h.52q.24 0 .24.24v.52q0 .24-.24.24h-.52q-.24 0-.24-.24v-.52q0-.24.24-.24z`
  return `M${x} ${y}h1v1h-1z`
}

export function renderQr(matrix: QrCodeGenerateResult, design: QrDesign) {
  const { size, data, types } = matrix
  const { width, height, style, logo, foreground, background, transparent } = design
  const margin = Math.max(design.margin, minimumMargin)
  const span = size + 2 * margin
  const viewWidth = span * width / Math.min(width, height)
  const viewHeight = span * height / Math.min(width, height)
  const logoLimit = Math.floor(size * Math.min(design.logoSize, maximumLogo) / 100)
  // Match the odd matrix size so the plate covers whole modules around the center.
  const logoSpan = logo ? Math.max(3, logoLimit - (logoLimit + 1) % 2) : 0
  const first = (size - logoSpan) / 2
  const end = first + logoSpan
  let modules = ''
  let logoClip = ''
  data.forEach((row, y) => row.forEach((dark, x) => {
    const isData = types[y][x] === QrCodeDataType.Data
    if (logo && isData && x >= first && x < end && y >= first && y < end) {
      logoClip += darkModule(x, y, 'Klasický')
    } else if (dark) {
      modules += darkModule(x, y, isData ? style : 'Klasický')
    }
  }))
  const plate = transparent ? '#FFFFFF' : background
  const logoMarkup = logo
    ? `<defs><clipPath id="logo"><path d="${logoClip}"/></clipPath></defs><g clip-path="url(#logo)"><rect x="${first}" y="${first}" width="${logoSpan}" height="${logoSpan}" fill="${plate}"/><image x="${first + 0.5}" y="${first + 0.5}" width="${logoSpan - 1}" height="${logoSpan - 1}" href="${logo}"/></g>`
    : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${viewWidth} ${viewHeight}">` +
    (transparent ? '' : `<rect width="100%" height="100%" fill="${background}"/>`) +
    `<g transform="translate(${(viewWidth - size) / 2} ${(viewHeight - size) / 2})"><path fill="${foreground}" d="${modules}"/>${logoMarkup}</g></svg>`
}

export function qrPreview(svg: string) {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
}

async function drawImage(url: string, dimensions: (image: HTMLImageElement) => [number, number]) {
  const image = new Image()
  image.src = url
  await image.decode()
  const canvas = document.createElement('canvas')
  const [width, height] = dimensions(image)
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Prohlížeč nemohl připravit obrázek.')
  context.drawImage(image, 0, 0, width, height)
  return canvas
}

export async function readQrLogo(file: File) {
  if (!/^image\//.test(file.type) || file.size > 10 * 1024 * 1024) {
    throw new Error('Vyberte obrázek do 10 MB.')
  }
  const url = URL.createObjectURL(file)
  try {
    const canvas = await drawImage(url, ({ naturalWidth, naturalHeight }) => {
      const scale = Math.min(1, 512 / Math.max(naturalWidth, naturalHeight))
      return [Math.max(1, Math.round(naturalWidth * scale)), Math.max(1, Math.round(naturalHeight * scale))]
    })
    return canvas.toDataURL('image/png')
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function exportQr(svg: string, format: 'png' | 'svg' | 'webp') {
  if (format === 'svg') return new Blob([svg], { type: 'image/svg+xml' })
  const canvas = await drawImage(qrPreview(svg), (image) => [image.naturalWidth, image.naturalHeight])
  const type = `image/${format}`
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 1))
  if (blob?.type !== type) throw new Error(`Prohlížeč nepodporuje export ${format.toUpperCase()}.`)
  return blob
}

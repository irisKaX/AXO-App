export const bodies = [
  'Čtverce', 'Oblázky', 'Tečky', 'Tekutý', 'Diamanty', 'Pixely', 'Lístky', 'Vlny', 'Sloupky', 'Mozaika',
  'Křížky', 'Voštiny', 'Srdce', 'Hvězdy', 'Stehy', 'Bubliny', 'Kapky', 'Tkanina', 'Labyrint', 'Květy',
] as const
export const frames = ['Čtverec', 'Zaoblený', 'Kruh', 'Osmiúhelník', 'List', 'Kapka', 'Polštář', 'Štít'] as const
export const centers = ['Čtverec', 'Zaoblený', 'Kruh', 'Osmiúhelník', 'List', 'Kapka', 'Srdce', 'Květ'] as const
export const layouts = ['Jedna barva', 'Přechod', 'Záře', 'Skupiny', 'Body', 'Řádky', 'Prstence', 'Vlnění'] as const
export type Body = typeof bodies[number]
export type Frame = typeof frames[number]
export type Center = typeof centers[number]
export type Layout = typeof layouts[number]
export type Paint = { layout: Layout, colors: string[], angle: number }
export type Artwork = {
  body: Body
  frame: Frame
  center: Center
  logo: boolean
  paint: Paint
  frameColor?: string
  centerColor?: string
}
export const o2Blue = '#0050FF'

function ink(layout: Layout, colors: string[], angle = 45): Paint {
  return { layout, colors, angle }
}
export const inks = {
  Černá: ink('Jedna barva', ['#171717']),
  'O₂ modrá': ink('Jedna barva', [o2Blue]),
  'O₂ fialová': ink('Přechod', [o2Blue, '#8720D6']),
  'Polární záře': ink('Záře', ['#007E78', '#0050FF', '#48118D']),
  'Dračí ovoce': ink('Přechod', ['#CB174D', '#90108C', '#4618A1'], 110),
  'Lesní tůň': ink('Přechod', ['#00794E', '#003D85'], 135),
  'Terakota': ink('Přechod', ['#8B2E0B', '#CB2028'], 60),
  'Grafit': ink('Záře', ['#576278', '#0E1427']),
  'Spektrum': ink('Skupiny', ['#1137C4', '#CA1D37', '#007661', '#6B23BE', '#AC4705']),
  'Karneval': ink('Body', ['#C00061', '#9020B2', '#006E81', '#2035B9']),
  'Laguna': ink('Řádky', ['#033475', '#0050DF', '#0068A8', '#007B72']),
  'Orchidej': ink('Prstence', ['#300E87', '#7826CB', '#BF1665', '#4E148C']),
  'Korál': ink('Vlnění', ['#A20D40', '#CF3211', '#431670', '#C41365']),
  'Tajga': ink('Skupiny', ['#003B44', '#00783B', '#1B4C87', '#467111']),
  'Indigo': ink('Body', ['#291774', '#5624BB', '#2D43CA', '#7936AC']),
  'Hlubina': ink('Vlnění', ['#0C2162', '#0050FF', '#6932CC', '#00767A']),
}
export const presets = {
  'Klasický černý': preset('Čtverce', 'Čtverec', 'Čtverec', 'Černá'),
  'O₂ Signature': preset('Oblázky', 'Zaoblený', 'Zaoblený', 'O₂ modrá', true),
  'O₂ Aurora': preset('Tekutý', 'Polštář', 'Kruh', 'O₂ fialová', true),
  'Příliv': preset('Vlny', 'Kruh', 'Kruh', 'Laguna'),
  'Konfety': preset('Mozaika', 'Zaoblený', 'Čtverec', 'Spektrum'),
  'Amor': preset('Srdce', 'Zaoblený', 'Zaoblený', 'Dračí ovoce'),
  'Mikádo': preset('Sloupky', 'Zaoblený', 'Zaoblený', 'Polární záře'),
  'Jantar': preset('Voštiny', 'Zaoblený', 'Zaoblený', 'Terakota'),
  'Flóra': preset('Kapky', 'List', 'List', 'Lesní tůň'),
  'Severka': preset('Hvězdy', 'Kruh', 'Kruh', 'Orchidej'),
  'Tekutý propojený': preset('Tekutý', 'Polštář', 'Kruh', 'Černá'),
  'Kruhové body': preset('Tečky', 'Kruh', 'Kruh', 'Černá'),
  'Geometrický': preset('Diamanty', 'Osmiúhelník', 'Osmiúhelník', 'Černá'),
  'Organický': preset('Lístky', 'List', 'List', 'Černá'),
  'Minimální pixel': preset('Pixely', 'Čtverec', 'Čtverec', 'Černá'),
  'Jemně zaoblený': preset('Oblázky', 'Zaoblený', 'Zaoblený', 'Černá'),
  'Rytmus': preset('Křížky', 'Štít', 'Zaoblený', 'Hlubina'),
  'Kaleidoskop': preset('Květy', 'Kruh', 'Květ', 'Karneval'),
  'Atlas': preset('Tkanina', 'Zaoblený', 'Zaoblený', 'Korál'),
  'Okruh': preset('Labyrint', 'Polštář', 'Zaoblený', 'Tajga'),
}
function preset(body: Body, frame: Frame, center: Center, color: keyof typeof inks, logo = false): Artwork {
  return { body, frame, center, paint: inks[color], logo }
}
export type QrStyle = keyof typeof presets
export const qrStyles = Object.keys(presets) as QrStyle[]

// Keep the choice of ink independent of the SVG resolution and the order in
// which modules are rendered. No random seed, timestamps or raster sampling.
export function inkIndex(paint: Paint, x: number, y: number, size: number) {
  const count = paint.colors.length
  const group = Math.max(3, Math.round(size / 9))
  switch (paint.layout) {
    case 'Body': return hash(x, y) % count
    case 'Skupiny': return hash(Math.floor(x / group), Math.floor(y / group)) % count
    case 'Řádky': return Math.floor(y / group) % count
    case 'Prstence': return Math.floor(Math.hypot(x - size / 2, y - size / 2) / 2) % count
    case 'Vlnění': return Math.floor((y + group * (1 + Math.sin(x * 7 / size))) / group) % count
    default: return 0
  }
}

export function hash(x: number, y: number) {
  const h = Math.imul(x + 13, 73856093) ^ Math.imul(y + 1, 19349663)
  return (h ^ h >>> 13) >>> 0
}

export function gradient({ layout, colors, angle }: Paint, size: number) {
  if (layout !== 'Přechod' && layout !== 'Záře') return ''
  const stops = colors.map((color, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${color}"/>`).join('')
  const attrs = 'id="ink" gradientUnits="userSpaceOnUse"'
  if (layout === 'Záře') {
    return `<radialGradient ${attrs} cx="${size * .4}" cy="${size * .4}" r="${size * .7}">${stops}</radialGradient>`
  }
  const theta = angle * Math.PI / 180
  const cos = Math.cos(theta), sin = Math.sin(theta)
  const half = size / 2
  const length = half * (Math.abs(cos) + Math.abs(sin))
  return `<linearGradient ${attrs} x1="${half - cos * length}" y1="${half - sin * length}" x2="${half + cos * length}" y2="${half + sin * length}">${stops}</linearGradient>`
}

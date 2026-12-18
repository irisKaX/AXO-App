import { readPreference } from '../../core/data/preferences'

export const catalog = {
  inspector: ['Page Inspector', 'Analýza obsahu stránky a návrat k posledním výsledkům.'],
  preflight: ['Preflight', 'Kontrola stránky před publikací a přehled nálezů.'],
  xray: ['X-Ray', 'Prozkoumejte prvky přímo na živé stránce.'],
  converter: ['WebP Konvertor', 'Vyberte nebo přetáhněte obrázky k převodu do WebP.'],
  screenshot: ['Screenshot', 'Pořiďte snímek vybrané stránky.'],
  editor: ['AXO Editor', 'Otevřete obrázek z počítače nebo poslední snímek.'],
  qr: ['QR Generátor', 'Vytvořte QR kód ze stránky, vlastní adresy nebo textu.'],
  pdf: ['PDF dokumenty', 'Vyhledá PDF soubory na aktuální stránce a umožní jejich rychlé hromadné stažení.'],
} as const
export const sizes = { XS: [1, 1], S: [2, 1], M: [2, 2], L: [3, 2] } as const
export type Id = keyof typeof catalog
export type Size = keyof typeof sizes
export type Tile = { id: Id; cell: number; size: Size }
export const ids = Object.keys(catalog) as Id[]
export const choices = (id: Id) =>
  (Object.keys(sizes) as Size[]).filter((s) => s !== 'L' || id === 'inspector' || id === 'preflight')
export const key = 'axo.dashboard.layout.v3'
export const defaults: Tile[] = [
  { id: 'inspector', cell: 2, size: 'M' },
  { id: 'xray', cell: 10, size: 'S' },
  { id: 'preflight', cell: 12, size: 'M' },
  { id: 'screenshot', cell: 14, size: 'S' },
  { id: 'pdf', cell: 16, size: 'S' },
  { id: 'converter', cell: 20, size: 'S' },
  { id: 'editor', cell: 22, size: 'XS' },
  { id: 'qr', cell: 23, size: 'XS' },
]
export const cells = Array.from({ length: 24 }, (_, i) => i)
export function position(cell: number, size: Size) {
  const [w, h] = sizes[size]
  return { gridColumn: (cell % 6) + 1 + ' / span ' + w, gridRow: Math.floor(cell / 6) + 1 + ' / span ' + h }
}

function area(cell: number, size: Size) {
  const [w, h] = sizes[size]
  return Array.from({ length: w * h }, (_, i) => cell + (i % w) + 6 * Math.floor(i / w))
}
export function fits(layout: Tile[], cell: number, size: Size) {
  const [w, h] = sizes[size]
  if (!cells.includes(cell) || (cell % 6) + w > 6 || Math.floor(cell / 6) + h > 4) return false
  const occupied = new Set([0, 1, 6, 7, 4, 5, ...layout.flatMap((t) => area(t.cell, t.size))])
  return area(cell, size).every((i) => !occupied.has(i))
}

// Try the original corner first, then grow left/up while retaining the original footprint.
export function placement(layout: Tile[], id: Id, size: Size, preferred?: number) {
  const self = layout.find((t) => t.id === id)
  const rest = layout.filter((t) => t.id !== id)
  const anchor = self?.cell ?? preferred
  const candidates = anchor === undefined ? cells : [anchor, ...cells.filter((c) => area(c, size).includes(anchor))]
  const cell = candidates.find((c) => fits(rest, c, size))
  return cell === undefined ? undefined : { id, size, cell }
}
export function move(layout: Tile[], from: Tile, cell: number) {
  const to = layout.find((t) => t.cell === cell)
  if (
    from.cell === cell ||
    (to
      ? from.size !== to.size
      : !fits(
          layout.filter((t) => t !== from),
          cell,
          from.size,
        ))
  )
    return
  return layout.map((t) => (t === from ? { ...t, cell } : t === to ? { ...t, cell: from.cell } : t))
}

export function readLayout(): Tile[] {
  const saved = readPreference(key)
  if (Array.isArray(saved)) {
    const result: Tile[] = []
    for (const t of saved) {
      if (
        !t ||
        !ids.includes(t.id) ||
        !choices(t.id).includes(t.size) ||
        result.some((a) => a.id === t.id) ||
        !fits(result, t.cell, t.size)
      )
        return defaults
      result.push({ id: t.id, cell: t.cell, size: t.size })
    }
    return result
  }
  // Old slots have no coordinates or sizes. Preserve the order of supported favorites
  // in the lower two columns of tool rows without modifying the original preferences.
  const v2 = readPreference('axo.dashboard.layout.v2')
  const old = Array.isArray(v2) && v2.length === 6 ? v2 : readPreference('axo.dashboard.layout.v1')
  if (!Array.isArray(old) || ![5, 6].includes(old.length)) return defaults
  const tools = defaults.slice(3).map((t) => t.id)
  const order = [...new Set([...old.filter((v) => tools.includes(v)), ...tools])]
  return defaults.map((t, i) => (i < 3 ? t : { ...t, id: order[i - 3] }))
}

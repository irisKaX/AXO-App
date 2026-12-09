import type { PageMetadata } from '../../core/bridge/bridge'
import { identifyAsset } from '../../core/data/identity'

export const colors = { Assets: '#7e22ce', Components: '#1d4ed8', Headings: '#b45309', Links: '#0f766e', Images: '#15803d' }
export type Layer = keyof typeof colors
export type Detail = { layer: Layer; label: string; value: string; fields: string[] }
export type Entry = Detail & { element: Element }

export function layersOf(data: PageMetadata, bindings: WeakMap<object, Element>) {
  const layers: Record<Layer, Entry[]> = { Assets: [], Components: [], Headings: [], Links: [], Images: [] }
  function add(row: object, layer: Layer, label: string, value: string, ...fields: string[]) {
    const element = bindings.get(row)
    if (element?.isConnected) layers[layer].push({ element, layer, label, value, fields })
  }
  for (const h of data.headings) add(h, 'Headings', 'H' + h.level, h.text)
  for (const l of data.linkDetails ?? []) {
    const kind = new URL(l.url).origin === location.origin ? 'Interní' : 'Externí'
    add(l, 'Links', kind, l.url, 'Text · ' + (l.anchor || '—'), 'rel · ' + (l.rel || '—'), 'target · ' + (l.target || '—'))
  }
  for (const [i, image] of data.images.entries()) {
    const url = URL.canParse(image.url) ? new URL(image.url) : undefined
    const id = url && /^https?:$/.test(url.protocol) ? identifyAsset(url, location.hostname) : undefined
    if (id) add(image, 'Assets', id.key, id.key, id.kind, 'Zdroj · ' + id.source, 'Výskyt ve sběru · ' + (i + 1))
    add(image, 'Images', image.kind === 'background' ? 'Pozadí CSS' : 'Obrázek', url?.protocol === 'data:' ? 'Vložený obrázek' : image.url,
      'ALT · ' + (image.alt ?? 'nedostupné'), 'Zdroj · ' + (image.width ?? '?') + ' × ' + (image.height ?? '?'),
      'Vykresleno · ' + (image.renderedWidth ?? '?') + ' × ' + (image.renderedHeight ?? '?'),
      'Identita assetu · ' + (id?.kind ?? 'unknown'))
  }
  for (const c of data.components ?? []) {
    add(c, 'Components', c.type ?? 'Komponenta', c.id ?? '', c.kind, 'Zdroj · ' + c.source)
  }
  const components = new Map(layers.Components.map(row => [row.element, row]))
  for (const row of layers.Components) {
    for (let ancestor = row.element.parentElement; ancestor; ancestor = ancestor.parentElement) {
      const parent = components.get(ancestor)
      if (parent) {
        row.fields.push('Nadřazená komponenta · ' + (parent.value || parent.label))
        break
      }
    }
  }
  return layers
}

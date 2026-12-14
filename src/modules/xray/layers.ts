import type { PageMetadata } from '../../core/bridge/bridge'
import { identifyAsset } from '../../core/data/identity'
import { isPageContent } from '../../core/collector/relevance'
import { currentComponent } from '../../core/domains/adapter'

export const colors = { Assets: '#7e22ce', Components: '#1d4ed8', Headings: '#b45309', Links: '#0f766e', Images: '#15803d' }
export type Layer = keyof typeof colors
export type Detail = { layer: Layer; label: string; value: string; fields: string[] }
export type Entry = Detail & { element: Element }

export function layersOf(data: PageMetadata, bindings: WeakMap<object, Element>) {
  const layers: Record<Layer, Entry[]> = { Assets: [], Components: [], Headings: [], Links: [], Images: [] }
  function add(row: { global?: boolean }, layer: Layer, label: string, value: string, ...fields: string[]) {
    const element = bindings.get(row)
    if (element?.isConnected && isPageContent(row)) layers[layer].push({ element, layer, label, value, fields })
  }
  for (const h of data.headings) add(h, 'Headings', 'H' + h.level, h.text)
  for (const l of data.linkDetails ?? []) {
    const kind = new URL(l.url).origin === location.origin ? 'Interní' : 'Externí'
    // #36: tooltip, detail and copy present the same safe target, including a plain fragment.
    add(l, 'Links', kind, l.display || l.url, 'Text · ' + (l.anchor || '—'), 'rel · ' + (l.rel || '—'), 'target · ' + (l.target || '—'))
  }
  // Occurrences are numbered over the complete evidence, as stored (assets.ts); global ones are not shown.
  const occurrences = new Map<string, number>()
  for (const image of data.images) {
    const id = /^https?:\/\//i.test(image.url) ? identifyAsset(new URL(image.url), location.hostname) : undefined
    if (id) {
      const occurrence = (occurrences.get(id.key) ?? 0) + 1
      occurrences.set(id.key, occurrence)
      add(image, 'Assets', id.key, id.key, id.kind, 'Druh · obrázek', 'Zdroj · ' + id.source, 'Výskyt · ' + occurrence)
    }
    add(image, 'Images', image.kind === 'background' ? 'Pozadí CSS' : 'Obrázek', image.url.startsWith('data:') ? 'Vložený obrázek' : image.url,
      'ALT · ' + (image.kind === 'background' ? 'nepoužívá se' : image.alt === null ? 'chybí' : image.alt || 'prázdný'), 'Zdroj · ' + (image.width ?? '?') + ' × ' + (image.height ?? '?'),
      'Vykresleno · ' + (image.renderedWidth ?? '?') + ' × ' + (image.renderedHeight ?? '?'),
      'Identita assetu · ' + (id?.kind ?? 'unknown'))
  }
  // Assets hold only identities read from the page (#30): a component's own real ID joins the image assets,
  // numbered separately, so an image and a component never share occurrences. Derived and unknown stay in Components.
  const componentOccurrences = new Map<string, number>()
  for (const row of data.components ?? []) {
    const c = currentComponent(row)
    const parent = c.parentIndex === undefined ? undefined : data.components?.[c.parentIndex]
    // The page is no occurrence on screen: it never counts towards a component's occurrences.
    if (c.kind === 'real' && c.id && c.type !== 'page') {
      const occurrence = (componentOccurrences.get(c.id) ?? 0) + 1
      componentOccurrences.set(c.id, occurrence)
      add(row, 'Assets', c.id, c.id, c.kind, c.type === 'module' ? 'Druh · sekce (modul)' : 'Druh · komponenta' + (c.type ? ' ' + c.type : ''), 'Zdroj · ' + c.source, 'Výskyt · ' + occurrence)
    }
    // A derived ID is AXO's own (module ID plus position); its module part is the closest real CMS ID.
    const closest = c.kind === 'derived' && c.source === 'module-position' ? c.id?.split('/')[0] : undefined
    add(row, 'Components', c.type ?? 'Komponenta', c.id ?? '', c.kind, 'Zdroj · ' + c.source,
      ...(c.kind === 'real' ? [] : [c.kind === 'derived' ? 'Odvozeno AXO, není CMS ID' : 'CMS ID nedostupné']),
      ...(closest ? ['Nejbližší CMS ID · ' + closest] : []),
      ...(c.tracking && c.source !== 'tracking-id' ? ['Tracking ID · ' + c.tracking + ' (analytika, není CMS ID)'] : []),
      ...(c.reference ? ['Načítá obsah · ' + c.reference + ' (odkaz, není vlastní ID)'] : []),
      ...(parent ? ['Nadřazená komponenta · ' + (currentComponent(parent).id ?? parent.type)] : []))
  }
  return layers
}

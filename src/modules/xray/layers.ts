import type { PageMetadata } from '../../core/bridge/bridge'
import { maskedTarget } from '../../core/collector/linkContext'
import { privateText, protectedElement } from '../../core/collector/privacy'
import { identifyAsset } from '../../core/data/identity'
import { isPageContent } from '../../core/collector/relevance'
import { currentComponent } from '../../core/domains/adapter'

export const colors = { Assets: '#7e22ce', Components: '#1d4ed8', Headings: '#b45309', Links: '#0f766e', Images: '#15803d' }
export type Layer = keyof typeof colors
export const names = { Universal: 'Univerzální', Assets: 'Assety', Components: 'Komponenty', Headings: 'Nadpisy', Links: 'Odkazy', Images: 'Obrázky' }
export type Mode = keyof typeof names
export type Detail = { layer: Layer; label: string; value: string; fields: string[] }
type Section = 'Images' | 'Headings' | 'Links'
type Fact = [string, string | undefined]
type Card = { title: string; facts: Fact[]; section?: Section; control?: boolean }
export type Entry = Detail & Card & { element: Element; identity: string }

// Kept inside the isolated world. Even changes hidden by URL masking invalidate a pin.
export function identity(element: Element) {
  const anchor = element.closest('a,area')
  return JSON.stringify([document.baseURI, anchor?.getAttribute('href'), element.id,
    element.getAttribute('data-tracking-button-id'), element.getAttribute('aria-label'),
    element.matches('h1,h2,h3,h4,h5,h6,a,button,[role=button]') && !privateText(element) ? element.textContent : null,
    element instanceof HTMLImageElement ? [element.currentSrc, element.src, element.alt] : getComputedStyle(element).backgroundImage])
}

function tracking(element?: Element): Fact[] {
  const value = element && !protectedElement(element) && element.getAttribute('data-tracking-button-id')
  return value && /^[\w.:-]{1,64}$/.test(value) ? [['Tracking ID', value]] : []
}

function format(url: string) {
  const type = /^data:image\/([a-z0-9.+-]+)[;,]/i.exec(url)?.[1] ||
    (performance.getEntriesByName(url)[0] as {contentType?:string} | undefined)?.contentType?.split('/')[1] ||
    /\.(webp|avif|png|gif|jpe?g|svg|bmp|ico)$/i.exec(url.split(/[?#]/)[0])?.[1]
  return type?.split('+')[0].toUpperCase()
}

export function layersOf(data: PageMetadata, bindings: WeakMap<object, Element>) {
  const layers: Record<Mode, Entry[]> = { Universal: [], Assets: [], Components: [], Headings: [], Links: [], Images: [] }
  function add(row: { global?: boolean }, layer: Layer, label: string, value: string, card: Card, ...fields: string[]) {
    const element = bindings.get(row)
    if (element?.isConnected && isPageContent(row)) layers[layer].push({ element, layer, label, value, fields, ...card, identity: identity(element) })
  }
  for (const h of data.headings) {
    const length = Array.from(h.text).length
    const unit = length === 1 ? ' znak' : length > 1 && length < 5 ? ' znaky' : ' znaků'
    add(h, 'Headings', 'H' + h.level, h.text, {
      title: 'Nadpis', section: 'Headings', facts: [['Úroveň', 'H' + h.level], ['Délka', h.text ? length + (h.text.length === 2048 ? '+' : '') + unit : undefined]]
    })
  }
  for (const l of data.linkDetails ?? []) {
    const kind = new URL(l.url).origin === location.origin ? 'Interní' : 'Externí'
    const href = bindings.get(l)?.getAttribute('href')
    const destination = href ? maskedTarget(href, document.baseURI) : l.display || l.url
    // #36: tooltip, detail and copy present the same safe target, including a plain fragment.
    add(l, 'Links', kind, destination, {
      title: l.cta ? 'Tlačítko' : 'Odkaz', section: 'Links', facts: [['Cíl', destination], ...tracking(bindings.get(l))]
    }, 'Text · ' + (l.anchor || '—'), 'rel · ' + (l.rel || '—'), 'target · ' + (l.target || '—'))
  }
  // Occurrences are numbered over the complete evidence, as stored (assets.ts); global ones are not shown.
  const occurrences = new Map<string, number>()
  for (const image of data.images) {
    const id = /^https?:\/\//i.test(image.url) ? identifyAsset(new URL(image.url), location.hostname) : undefined
    const element = bindings.get(image)
    const href = element?.closest('a[href]')?.getAttribute('href')
    const target = href && maskedTarget(href, document.baseURI)
    const source = image.url.startsWith('data:') ? 'Vložený obrázek' : image.url && maskedTarget(image.url, document.baseURI)
    const facts: Fact[] = id?.kind === 'real' ? [['ID assetu', id.key]] : [['ID assetu', undefined], ['Zdroj', source || undefined]]
    if (target) facts.push(['Cíl', target])
    else {
      const width = image.width ?? image.renderedWidth
      const height = image.height ?? image.renderedHeight
      if (image.kind !== 'background') facts.push(['ALT', image.alt === null ? undefined : image.alt || 'Prázdný'])
      const dimensions = width && height ? Math.round(width) + ' × ' + Math.round(height) + ' px' : undefined
      const type = format(image.url)
      facts.push([image.width ? 'Rozměry' : 'Vykresleno', dimensions], ['Formát', type === 'WEBP' ? 'WebP' : type])
    }
    const card: Card = { section:'Images', title: target ? 'Obrázek s odkazem' : image.kind === 'background' ? 'Pozadí CSS' : 'Obrázek', facts }
    if (id) {
      const occurrence = (occurrences.get(id.key) ?? 0) + 1
      occurrences.set(id.key, occurrence)
      add(image, 'Assets', id.kind === 'real' ? id.key : source, id.kind === 'real' ? id.key : source, card, id.kind, 'Druh · obrázek', 'Zdroj · ' + id.source, 'Výskyt · ' + occurrence)
    }
    add(image, 'Images', image.kind === 'background' ? 'Pozadí CSS' : 'Obrázek', source, card,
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
    const facts: Fact[] = [['Typ', c.type], ['CMS ID', c.kind === 'real' ? c.id : undefined]]
    if (c.kind === 'derived') facts.push(['Odvozeno AXO', c.id])
    if (c.tracking) facts.push(['Tracking ID', c.tracking])
    const card = { title: 'Komponenta', facts }
    if (c.kind === 'real' && c.id && c.type !== 'page') {
      const occurrence = (componentOccurrences.get(c.id) ?? 0) + 1
      componentOccurrences.set(c.id, occurrence)
      add(row, 'Assets', c.id, c.id, card, c.kind, c.type === 'module' ? 'Druh · sekce (modul)' : 'Druh · komponenta' + (c.type ? ' ' + c.type : ''), 'Zdroj · ' + c.source, 'Výskyt · ' + occurrence)
    }
    // A derived ID is AXO's own (module ID plus position); its module part is the closest real CMS ID.
    const closest = c.kind === 'derived' && c.source === 'module-position' ? c.id?.split('/')[0] : undefined
    add(row, 'Components', c.type ?? 'Komponenta', c.id ?? '', card, c.kind, 'Zdroj · ' + c.source,
      ...(c.kind === 'real' ? [] : [c.kind === 'derived' ? 'Odvozeno AXO, není CMS ID' : 'CMS ID nedostupné']),
      ...(closest ? ['Nejbližší CMS ID · ' + closest] : []),
      ...(c.tracking && c.source !== 'tracking-id' ? ['Tracking ID · ' + c.tracking + ' (analytika, není CMS ID)'] : []),
      ...(c.reference ? ['Načítá obsah · ' + c.reference + ' (odkaz, není vlastní ID)'] : []),
      ...(parent ? ['Nadřazená komponenta · ' + (currentComponent(parent).id ?? parent.type)] : []))
  }
  // A nested image wins the hit test over its enclosing link, retaining both facts.
  const items = new Map<Element, Entry>()
  for (const entry of [...layers.Components, ...layers.Images, ...layers.Links, ...layers.Headings]) items.set(entry.element, entry)
  for (const control of data.controls ?? []) {
    const element = bindings.get(control)
    if (!element?.isConnected || !isPageContent(control)) continue
    const facts: Fact[] = [['Název', control.name || undefined], ...tracking(element)]
    if (control.cmsId) facts.push(['CMS ID', control.cmsId])
    items.set(element, { element, layer:'Links', label:'Tlačítko', title:'Tlačítko', control:true,
      section:'Links', value:control.name, fields:[], facts, identity:identity(element) })
  }
  layers.Universal = [...items.values()].sort((a,b) => a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1)
  return layers
}

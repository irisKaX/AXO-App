import { componentIdentity, type ComponentIdentity, type IdentifierKind } from './adapter'
import { adapterFor } from './index'

type Counts = Record<IdentifierKind, number>
const empty = (): Counts => ({ real: 0, derived: 0, unknown: 0 })

/**
 * Counts how many images and components of a rendered page have real, derived or unknown
 * identifiers under the page's domain adapter. Used to verify identifier availability on live pages;
 * it returns numbers only, never page content.
 */
export function inspectIdentifiers(document: Document, host = document.location?.hostname ?? '') {
  const adapter = adapterFor(host)
  const images = empty()
  for (const image of Array.from(document.images)) {
    const source = (image.currentSrc || image.getAttribute('src') || '').trim()
    let url: URL | undefined
    try { url = source ? new URL(source, document.baseURI) : undefined } catch { url = undefined }
    if (!url || (url.protocol !== 'https:' && url.protocol !== 'http:')) images.unknown++
    else if (adapterFor(url.hostname)?.assetIdentity(url)) images.real++
    else images.derived++
  }

  const components = empty()
  for (const { kind } of componentsOf(document, host)) components[kind]++
  return { adapter: adapter?.id ?? null, images, components }
}

/**
 * Components of a document under its domain adapter's rules, in document order; empty without rules.
 * Shared by the identifier counts, served HTML and the bounded live DOM capture.
 */
export function componentsOf(document: Document, host: string, options?: {
  elements: Element[]; limit: number; bind: (row: ComponentIdentity, element: Element) => void
}): ComponentIdentity[] {
  const rules = adapterFor(host)?.componentRules
  if (!rules) return []
  const typeClass = new RegExp(rules.typeClass)
  const module = new RegExp(rules.idPattern)
  const seen = new Map<string, number>()
  const result: ComponentIdentity[] = []
  const positions = new WeakMap<Element, number>()
  for (const element of options?.elements ?? document.querySelectorAll('[class]')) {
    if (options && result.length >= options.limit) break
    const classes = Array.from(element.classList)
    const type = classes.find((name) => typeClass.test(name))
    if (!type) continue
    let parentIndex: number | undefined
    let moduleId: string | undefined
    for (let ancestor = element.parentElement; ancestor; ancestor = ancestor.parentElement) {
      parentIndex ??= positions.get(ancestor)
      moduleId ??= ancestor.id.match(module)?.[1]
      if (moduleId && parentIndex !== undefined) break
    }
    const scope = `${moduleId ?? ''}/${type}`
    const index = seen.get(scope) ?? 0
    seen.set(scope, index + 1)
    const identity = componentIdentity(rules, {
      id: element.id || undefined, classes,
      updateUrl: rules.updateAttribute ? element.getAttribute(rules.updateAttribute) ?? undefined : undefined,
      moduleId: moduleId ? rules.idPrefix + moduleId : undefined, index,
    })
    if (parentIndex !== undefined) identity.parentIndex = parentIndex
    positions.set(element, result.length)
    result.push(identity)
    options?.bind(identity, element)
  }
  return result
}

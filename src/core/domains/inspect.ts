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
 * Shared by the identifier counts above and the AXO Collector (served HTML).
 */
export function componentsOf(document: Document, host: string, bind?: (row: ComponentIdentity, element: Element) => void, limit = Infinity): ComponentIdentity[] {
  const rules = adapterFor(host)?.componentRules
  if (!rules) return []
  const typeClass = new RegExp(rules.typeClass)
  const module = new RegExp(rules.idPattern)
  const seen = new Map<string, number>()
  const result: ComponentIdentity[] = []
  for (const element of document.querySelectorAll('[class]')) {
    if (result.length >= limit) break
    const classes = Array.from(element.classList)
    const type = classes.find((name) => typeClass.test(name))
    if (!type) continue
    let container = element.parentElement
    while (container && !module.test(container.id)) container = container.parentElement
    const moduleId = container?.id.match(module)?.[1]
    const scope = `${moduleId ?? ''}/${type}`
    const index = seen.get(scope) ?? 0
    seen.set(scope, index + 1)
    const identity = componentIdentity(rules, {
      id: element.id || undefined, classes,
      updateUrl: rules.updateAttribute ? element.getAttribute(rules.updateAttribute) ?? undefined : undefined,
      moduleId: moduleId ? rules.idPrefix + moduleId : undefined, index,
    })
    result.push(identity)
    bind?.(identity, element)
  }
  return result
}

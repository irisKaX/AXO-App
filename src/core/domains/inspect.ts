import { componentIdentity, type ComponentIdentity, type ComponentRules, type IdentifierKind } from './adapter'
import { protectedElement } from '../collector/privacy'
import { adapterFor } from './index'

// A documented button type anywhere in the class list, whatever the order of the classes.
export function buttonCmsId(rules: ComponentRules, classes: string[], tracking?: string | null) {
  const button = classes.some(name => rules.trackingIdTypes?.includes(name))
  return tracking && button && new RegExp(`^${rules.idPrefix}\\d{1,12}$`).test(tracking) ? tracking : undefined
}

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
  const section = rules.moduleIdPattern ? new RegExp(rules.moduleIdPattern) : undefined
  const ownIdType = rules.ownIdTypeClass ? new RegExp(rules.ownIdTypeClass) : undefined
  const typeOf = (node: Element) => Array.from(node.classList).find((name) => typeClass.test(name)) ??
    (module.test(node.id) ? Array.from(node.classList).find((name) => ownIdType?.test(name)) : undefined) ??
    (section?.test(node.id) ? 'module' : undefined)
  const seen = new Map<string, number>()
  const result: ComponentIdentity[] = []
  // The page itself comes first; it has no element on screen, so it is never bound for the overlay.
  const page = rules.pageIdMeta ? pageIdentity(document, rules.pageIdMeta, rules.idPrefix) : undefined
  if (page) result.push(page)
  const positions = new WeakMap<Element, number>()
  for (const element of options?.elements ?? document.querySelectorAll('[class], [id]')) {
    if (protectedElement(element)) continue
    if (options && result.length >= options.limit) break
    const classes = Array.from(element.classList)
    const type = typeOf(element)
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
    const tracking = rules.trackingAttribute ? trackingOf(element, rules.trackingAttribute, (node) => Boolean(typeOf(node))) : undefined
    const trackingId = buttonCmsId(rules, classes, tracking)
    const identity = componentIdentity(rules, {
      id: element.id || undefined, classes,
      updateUrl: rules.updateAttribute ? element.getAttribute(rules.updateAttribute) ?? undefined : undefined,
      trackingId, moduleId: moduleId ? rules.idPrefix + moduleId : undefined, index,
    })
    identity.type = type
    if (parentIndex !== undefined) identity.parentIndex = parentIndex
    if (tracking) identity.tracking = tracking
    positions.set(element, result.length)
    result.push(identity)
    options?.bind(identity, element)
  }
  return result
}

/**
 * The element's own analytics identifier, or that of its only link or button when no closer component holds
 * that control (a section never takes its button's); plain short values only.
 */
function trackingOf(element: Element, attribute: string, typed: (node: Element) => boolean) {
  const controls = element.matches('a, button') ? [] : element.querySelectorAll('a, button')
  let owner: Element | null = controls.length === 1 ? controls[0] : null
  while (owner && owner !== element && !typed(owner)) owner = owner.parentElement
  const value = element.getAttribute(attribute) ?? (owner === element && !protectedElement(controls[0]) ? controls[0].getAttribute(attribute) : null)
  return value && /^[\w.:-]{1,64}$/.test(value) ? value : undefined
}

/**
 * The page's own ID: the last asset token of the adapter's `meta` (its value is a chain of tokens, e.g. a
 * section followed by the page). A value with anything else in it is not read.
 */
function pageIdentity(document: Document, name: string, prefix: string): ComponentIdentity | undefined {
  const meta = Array.from(document.querySelectorAll('meta')).find((element) => !protectedElement(element) && element.getAttribute('name')?.toLowerCase() === name)
  const value = meta?.getAttribute('content')?.trim() ?? ''
  // Tokens with at most one separator between them; nothing before the first or after the last.
  if (!new RegExp(`^${prefix}\\d{1,12}(?:[\\s,;:/._-]?${prefix}\\d{1,12}){0,7}$`).test(value)) return undefined
  const tokens = value.match(new RegExp(`${prefix}\\d{1,12}`, 'g'))!
  return { kind: 'real', id: tokens[tokens.length - 1], type: 'page', source: 'meta-' + name }
}

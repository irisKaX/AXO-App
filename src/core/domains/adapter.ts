/**
 * Domain adapters describe what AXO knows about one website. The core never names a site; it asks the
 * adapter of a host. A new website is a new file in this folder.
 *
 * Identifiers carry their origin, so AXO never presents a guess as a fact:
 * - `real`: read verbatim from the page or an address, in the site's own identifier scheme.
 *   It is real for the website; that it is the same ID an editor sees in the CMS is only known where
 *   the adapter says so (`source`).
 * - `derived`: computed by AXO (a normalized address, or a module ID plus position).
 * - `unknown`: the page offers nothing stable.
 */
export type IdentifierKind = 'real' | 'derived' | 'unknown'

export type AssetIdentityResult = {
  /** Identity within the domain, e.g. `a100001`. */
  key: string
  /** Where the identifier was read, e.g. `url-path`. */
  source: string
  /** Rendition of the asset when the address names one (O2 `field`: data, data2x…). */
  variant?: string
}

/** What AXO can read about one element that may be a component. */
export type ComponentInput = {
  id?: string
  classes: readonly string[]
  /** Address the element loads its content from: a reference to that content, never the element's own ID (#30). */
  updateUrl?: string
  /** Analytics value that the adapter's rules accept as this component's own ID (`trackingIdTypes`). */
  trackingId?: string
  /** Real ID of the closest enclosing module, if any. */
  moduleId?: string
  /** Position of the element among components of its type inside that module. */
  index: number
}

export type ComponentIdentity = {
  kind: IdentifierKind; id?: string; type?: string; source: string; parentIndex?: number; global?: boolean
  /** Analytics identifier of the element or its only link (#30); its identity only where `source` says so. */
  tracking?: string
  /** ID of the content the element loads (update address); a reference, not the element's identity. */
  reference?: string
}

/** Declarative rules: plain data, so the extension can apply them without site code (X-Ray, later). */
export type ComponentRules = {
  /** Class that names a component type. */
  typeClass: string
  /** Pattern of a real ID inside the element `id`; group 1 is the number. */
  idPattern: string
  updateAttribute?: string
  /** Pattern of the last path segment of the update address (parsed, query ignored); group 1 is the number. */
  updatePattern?: string
  /** Prefix of the identifiers, so `123` reads as `a123`. */
  idPrefix: string
  /** Element `id` of a content module (section) that has no type class; it is listed with type `module`. */
  moduleIdPattern?: string
  /** Classes that name a type only on an element whose own `id` carries a real ID (outer containers, items). */
  ownIdTypeClass?: string
  /** Attribute of an analytics identifier, shown apart from the identity. */
  trackingAttribute?: string
  /** Component types whose analytics value `<idPrefix><digits>` is their own CMS ID (documented buttons). */
  trackingIdTypes?: readonly string[]
  /** `meta` name whose value is a chain of asset tokens; the last one is the page's own ID. */
  pageIdMeta?: string
}

export interface DomainAdapter {
  id: string
  hosts: readonly string[]
  /** Public pages only: private, order and account areas are never collected. */
  isPublicUrl(url: URL): boolean
  /** Where collecting the public pages starts: robots.txt (its Sitemap lines) and the main sitemap. */
  crawl?: { robots: string; sitemap: string }
  /** Real asset identity read from an asset address, or undefined when the address has none. */
  assetIdentity(url: URL): AssetIdentityResult | undefined
  componentRules?: ComponentRules
}

/** Classifies a component by the adapter's rules (shared by AXO and, later, the extension overlay). */
export function componentIdentity(rules: ComponentRules, input: ComponentInput): ComponentIdentity {
  const typeClass = new RegExp(rules.typeClass)
  const type = input.classes.find((name) => typeClass.test(name))
  const update = rules.updatePattern && input.updateUrl ? lastSegment(input.updateUrl)?.match(new RegExp(rules.updatePattern)) : undefined
  const reference = update ? { reference: rules.idPrefix + update[1] } : {}
  const own = input.id?.match(new RegExp(rules.idPattern))
  if (own) return { kind: 'real', id: rules.idPrefix + own[1], type, source: 'element-id', ...reference }
  if (input.trackingId) return { kind: 'real', id: input.trackingId, type, source: 'tracking-id', ...reference }
  if (input.moduleId) return { kind: 'derived', id: `${input.moduleId}/${type ?? 'element'}#${input.index}`, type, source: 'module-position', ...reference }
  return { kind: 'unknown', type, source: 'none', ...reference }
}

/** Last path segment of an address as requested: `/loader?return=/-a1.xml` names `loader`, not `-a1.xml`. */
function lastSegment(address: string) {
  try { return decodeURIComponent(new URL(address, 'https://invalid.example/').pathname.split('/').pop() ?? '') } catch { return undefined }
}

/**
 * A stored component row as AXO reads it now. Evidence collected before #30 marked an update address as
 * the element's own ID (`real`, `update-url`); it is a reference to loaded content, so it reads as one. The
 * row keeps its position, type, parent and relevance; nothing else changes, so both generations stay readable.
 */
export function currentComponent<T extends ComponentIdentity>(row: T): T {
  if (row.kind !== 'real' || row.source !== 'update-url') return row
  const { id, ...rest } = row
  return { ...rest, kind: 'unknown', source: 'none', ...(id ? { reference: id } : {}) } as T
}

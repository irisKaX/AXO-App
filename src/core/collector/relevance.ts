import { currentComponent, type ComponentIdentity } from '../domains/adapter'
/**
 * Page content versus global elements (#32).
 *
 * The Collector reads the whole document and keeps every row; a row that is not part of the page's own
 * content carries `global: true`. Side Panel, Page Inspector and X-Ray present only page content through
 * `isPageContent` / `pageContent`; stored evidence stays complete for later analysis.
 *
 * Only documented evidence makes a row global; when in doubt it stays page content:
 * 1. Linked content is page content wherever it is and whether it is shown or not: an element (or its
 *    ancestor) named through `popovertarget`, `commandfor`, `aria-controls`, `aria-owns` or `aria-details`
 *    by a control that is itself page content under rules 2–5, wherever it is (in `main`, in a product
 *    intro in a page `header`). Menu controls stay global: a control with `aria-haspopup` menu/true, or a
 *    target that is, contains or lies in a navigation or menu, links nothing.
 * 2. Everything inside a visible `main` is page content (tabs, accordions, carousels, breadcrumbs).
 * 3. A site navigation landmark (`nav` or `role=navigation` outside `main` and `article`) is global.
 * 4. A visible element outside these is page content, also in a page `header` or `footer` (a product intro
 *    with the H1 beside `main`); content below the viewport and lazy images count as visible.
 * 5. A hidden element is global when it lies outside the visible `main` of a page that declares one, or,
 *    on a page without `main`, inside a site `header`/`footer` (`role=banner|contentinfo`) outside
 *    `article` (closed menus and drawers of the shared header). Other hidden elements stay page content.
 */

const navigation = 'nav, [role="navigation" i]'
const siteRegion = 'header, footer, [role="banner" i], [role="contentinfo" i]'
const pageRegion = 'main, [role="main" i], article, [role="article" i]'
const menu = navigation + ', [role="menu" i], [role="menubar" i]'
const relations = ['popovertarget', 'commandfor', 'aria-controls', 'aria-owns', 'aria-details']

/** Whether the element lies in a region matching `selector` that is not itself inside `main` or `article`. */
function inSiteRegion(element: Element, selector: string) {
  for (let region = element.closest(selector); region; region = region.parentElement?.closest(selector) ?? null) {
    if (!region.parentElement?.closest(pageRegion)) return true
  }
  return false
}

export type Relevance = { mains: Element[]; linked: Set<Element> }

/** What the rules need from a rendered document: its visible `main` regions and the content they control. */
export function relevanceOf(document: Document): Relevance {
  const mains = Array.from(document.querySelectorAll('main, [role="main" i]'))
    .filter(main => main.checkVisibility({ checkVisibilityCSS: true }))
  const linked = new Set<Element>()
  for (const control of Array.from(document.querySelectorAll(relations.map(name => `[${name}]`).join(', ')))) {
    if (/^(true|menu)$/i.test(control.getAttribute('aria-haspopup')?.trim() ?? '')) continue
    if (outsideContent(control, mains, () => control.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }))) continue
    for (const name of relations) {
      for (const id of control.getAttribute(name)?.split(/\s+/) ?? []) {
        const target = id ? document.getElementById(id) : null
        if (target && !target.closest(menu) && !target.querySelector(menu)) linked.add(target)
      }
    }
  }
  return { mains, linked }
}

/** Rules 2–5: the same test for collected rows and for the controls of rule 1. */
function outsideContent(element: Element, mains: Element[], visible: () => boolean) {
  if (mains.some(main => main.contains(element))) return false
  if (inSiteRegion(element, navigation)) return true
  if (visible()) return false
  return mains.length > 0 || inSiteRegion(element, siteRegion)
}

/** Rules 1–5 for an element of the rendered page; `visible` is read only when rule 5 needs it. */
export function isGlobalElement(element: Element, { mains, linked }: Relevance, visible: () => boolean) {
  for (let node: Element | null = element; node && linked.size; node = node.parentElement) if (linked.has(node)) return false
  return outsideContent(element, mains, visible)
}

type Row = { global?: boolean } | undefined

/** Whether a collected row is presented as content of the current page. Rows without classification are. */
export function isPageContent(row: Row) {
  return row?.global !== true
}

type Lists = {
  headings: { global?: boolean }[]
  links: string[]
  linkDetails?: { global?: boolean }[]
  components?: ComponentIdentity[]
}

/**
 * The presented view of collected data: headings, links and components of the page content. `links` and
 * `linkDetails` stay aligned. Component `parentIndex` keeps pointing into the complete collected list.
 */
export function pageContent<T extends Lists>(data: T): T {
  return {
    ...data,
    headings: data.headings.filter(isPageContent),
    links: data.links.filter((_, index) => isPageContent(data.linkDetails?.[index])),
    ...(data.linkDetails ? { linkDetails: data.linkDetails.filter(isPageContent) } : {}),
    ...(data.components ? { components: data.components.filter(isPageContent).map(currentComponent) } : {}),
  }
}

/** Group the page-content components by their own CMS ID, independently of image identity. */
export function cmsAssets(components: ComponentIdentity[] = []) {
  const ids = new Map<string, { type?: string; source: string; count: number }>()
  for (const component of components) {
    if (component.kind !== 'real' || !component.id || component.type === 'page') continue
    const row = ids.get(component.id)
    if (row) row.count++
    else ids.set(component.id, { type: component.type, source: component.source, count: 1 })
  }
  return ids
}

/**
 * Page content versus global elements (#32).
 *
 * The Collector reads the whole document and keeps every row; a row that is not part of the page's own
 * content carries `global: true`. Side Panel, Page Inspector and X-Ray present only page content through
 * `isPageContent` / `pageContent`; stored evidence stays complete for later analysis.
 *
 * A row is global when its element lies in
 * 1. a site-wide landmark: banner (`header` or `role=banner`), contentinfo (`footer` or `role=contentinfo`)
 *    or navigation (`nav` or `role=navigation`). As in the browser's accessibility mapping (HTML-AAM), a
 *    `header` or `footer` inside `main`, `article`, `aside`, `nav` or `section` belongs to that section, and a
 *    `nav` inside `main` or `article` (breadcrumbs, table of contents) belongs to the page;
 * 2. or a hidden element outside the visible `main` of a page that declares one (closed menus, drawers,
 *    dialogs). Hidden content inside `main` (tabs, accordions, carousels) and anything below the viewport or
 *    loaded lazily stays page content: hidden means hidden in the rendered layout, not off screen.
 * A page without these landmarks has no global rows, so nothing is removed on a guess.
 */

const landmark = 'header, footer, nav, [role="banner" i], [role="contentinfo" i], [role="navigation" i]'
const pageRegion = 'main, [role="main" i], article, [role="article" i]'
const sectionRegion = pageRegion + ', aside, section, nav, [role="complementary" i], [role="region" i], [role="navigation" i]'

/** Rule 1: the element lies in a site-wide banner, contentinfo or navigation landmark. */
export function inGlobalLandmark(element: Element) {
  for (let region = element.closest(landmark); region; region = region.parentElement?.closest(landmark) ?? null) {
    if (region.matches('[role="banner" i], [role="contentinfo" i]')) return true
    const navigation = region.matches('nav, [role="navigation" i]')
    if (!region.parentElement?.closest(navigation ? pageRegion : sectionRegion)) return true
  }
  return false
}

/** Visible `main` regions of a rendered document; empty when the page declares none. */
export function visibleMains(document: Document) {
  return Array.from(document.querySelectorAll('main, [role="main" i]'))
    .filter(main => main.checkVisibility({ checkVisibilityCSS: true }))
}

/** Rules 1 and 2 for an element of the rendered page; `visible` is read only when rule 2 needs it. */
export function isGlobalElement(element: Element, mains: Element[], visible: () => boolean) {
  if (inGlobalLandmark(element)) return true
  return mains.length > 0 && !mains.some(main => main.contains(element)) && !visible()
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
  components?: { global?: boolean }[]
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
    ...(data.components ? { components: data.components.filter(isPageContent) } : {}),
  }
}
